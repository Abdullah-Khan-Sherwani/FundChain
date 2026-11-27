// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title CampaignCore
/// @notice Milestone-based crowdfunding logic shared by the directly deployed Campaign and the
///         EIP-1167 clone variant. Parameters are fixed at initialisation and can never change.
abstract contract CampaignCore is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum State {
        Funding,
        Failed,
        Active,
        Completed,
        Cancelled
    }

    struct Milestone {
        string description;
        string proof;
        uint128 votesFor;
        uint128 votesAgainst;
        uint64 votingStart;
        uint64 votingEnd;
        uint8 percentage;
        bool approved;
        bool withdrawn;
    }

    struct Summary {
        string title;
        address creator;
        address token;
        uint128 goal;
        uint64 deadline;
        uint128 totalPledged;
        State state;
        uint8 milestoneCount;
        uint8 currentMilestone;
    }

    uint64 public constant VOTING_PERIOD = 7 days;

    // --- slot 0 (packed) ---
    address public token;
    State private _state;
    bool private _extended;
    bool private _votingActive;
    uint8 public currentMilestone;
    // --- slot 1 ---
    address public creator;
    uint64 public deadline;
    // --- slot 2 ---
    uint128 public goal;
    uint128 public totalPledged;
    // --- slot 3 ---
    uint128 public released;
    uint128 public unreleasedAtCancel;

    string public title;
    Milestone[] private _milestones;

    mapping(address account => uint128 amount) public pledges;
    mapping(address account => bool claimed) public refundClaimed;
    mapping(uint256 milestoneIdx => mapping(address voter => bool voted)) private _votes;

    bool internal _initialized;

    event Pledged(address indexed contributor, uint256 amount, uint256 totalPledged);
    event MilestoneSubmitted(uint8 indexed milestoneIdx, string proof, uint64 votingEnd);
    event Voted(uint8 indexed milestoneIdx, address indexed voter, bool approve, uint256 weight);
    event VotingExtended(uint8 indexed milestoneIdx, uint64 newVotingEnd);
    event MilestoneApproved(uint8 indexed milestoneIdx, uint256 votesFor, uint256 votesAgainst);
    event MilestoneFailed(uint8 indexed milestoneIdx, uint256 votesFor, uint256 votesAgainst);
    event CampaignCancelled(uint256 unreleased);
    event MilestoneWithdrawn(uint8 indexed milestoneIdx, uint256 amount);
    event RefundClaimed(address indexed contributor, uint256 amount);

    error AlreadyInitialized();
    error InvalidToken();
    error InvalidCreator();
    error InvalidGoal();
    error InvalidDeadline();
    error EmptyTitle();
    error InvalidMilestoneCount();
    error LengthMismatch();
    error InvalidPercentage();
    error InvalidPercentageSum();
    error AmountOutOfRange();
    error ZeroAmount();
    error PledgingClosedError();
    error FundingNotEnded();
    error CampaignNotActive();
    error NotCreator();
    error EmptyProof();
    error AllMilestonesSubmitted();
    error PreviousMilestoneNotWithdrawn();
    error VotingNotOpen();
    error VotingClosed();
    error VotingStillOpen();
    error NotAContributor();
    error AlreadyVoted();
    error MilestoneNotApproved();
    error AlreadyWithdrawn();
    error RefundNotAvailable();
    error RefundAlreadyClaimed();
    error NothingToRefund();

    modifier onlyCreator() {
        if (msg.sender != creator) revert NotCreator();
        _;
    }

    function _init(
        address token_,
        address creator_,
        string memory title_,
        uint256 goal_,
        uint256 deadline_,
        string[] memory descriptions,
        uint8[] memory percentages
    ) internal {
        if (_initialized) revert AlreadyInitialized();
        if (token_ == address(0)) revert InvalidToken();
        if (creator_ == address(0)) revert InvalidCreator();
        if (goal_ == 0 || goal_ > type(uint128).max) revert InvalidGoal();
        if (deadline_ <= block.timestamp || deadline_ > type(uint64).max) revert InvalidDeadline();
        if (bytes(title_).length == 0) revert EmptyTitle();

        uint256 count = descriptions.length;
        if (percentages.length != count) revert LengthMismatch();
        if (count < 2 || count > 5) revert InvalidMilestoneCount();

        uint256 sum;
        for (uint256 i; i < count; ) {
            if (percentages[i] == 0) revert InvalidPercentage();
            sum += percentages[i];
            _milestones.push(
                Milestone({
                    description: descriptions[i],
                    proof: "",
                    votesFor: 0,
                    votesAgainst: 0,
                    votingStart: 0,
                    votingEnd: 0,
                    percentage: percentages[i],
                    approved: false,
                    withdrawn: false
                })
            );
            unchecked {
                ++i;
            }
        }
        if (sum != 100) revert InvalidPercentageSum();

        _initialized = true;
        token = token_;
        creator = creator_;
        title = title_;
        goal = uint128(goal_);
        deadline = uint64(deadline_);
    }

    /// @notice Effective lifecycle state. Funding stays open until the deadline, then resolves to
    ///         Active (goal met) or Failed; voting phases use the stored state.
    function currentState() public view returns (State) {
        if (_state != State.Funding) return _state;
        if (block.timestamp > deadline) {
            return totalPledged >= goal ? State.Active : State.Failed;
        }
        return State.Funding;
    }

    /// @notice Pledge ERC-20 tokens. Allowed only while funding is open and before the deadline.
    function pledge(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (_state != State.Funding || block.timestamp > deadline) revert PledgingClosedError();

        uint128 amt = _toUint128(amount);
        // Effects before the token interaction (CEI).
        totalPledged += amt;
        pledges[msg.sender] += amt;
        emit Pledged(msg.sender, amount, totalPledged);

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Creator records proof for the current milestone and opens its voting window.
    function submitMilestone(string calldata proof) external nonReentrant onlyCreator {
        if (bytes(proof).length == 0) revert EmptyProof();
        if (currentMilestone >= _milestones.length) revert AllMilestonesSubmitted();
        if (_milestones[currentMilestone].approved) revert PreviousMilestoneNotWithdrawn();
        if (_votingActive) revert VotingNotOpen();

        _settleFunding();
        if (_state != State.Active) revert CampaignNotActive();

        // Voting weight is frozen from here on: `pledge` requires the Funding state.
        _extended = false;

        Milestone storage milestone = _milestones[currentMilestone];
        milestone.proof = proof;
        milestone.votingStart = uint64(block.timestamp);
        milestone.votingEnd = uint64(block.timestamp + VOTING_PERIOD);
        _votingActive = true;

        emit MilestoneSubmitted(currentMilestone, proof, milestone.votingEnd);
    }

    /// @notice Cast a pledge-weighted vote on the current milestone.
    function vote(bool approve) external nonReentrant {
        if (!_votingActive) revert VotingNotOpen();
        Milestone storage milestone = _milestones[currentMilestone];
        if (block.timestamp > milestone.votingEnd) revert VotingClosed();

        uint128 weight = pledges[msg.sender];
        if (weight == 0) revert NotAContributor();
        if (_votes[currentMilestone][msg.sender]) revert AlreadyVoted();
        _votes[currentMilestone][msg.sender] = true;

        if (approve) {
            milestone.votesFor += weight;
        } else {
            milestone.votesAgainst += weight;
        }
        emit Voted(currentMilestone, msg.sender, approve, weight);
    }

    /// @notice Close the current vote. Extends once on missing quorum, otherwise approves or cancels.
    function finalizeMilestone() external nonReentrant {
        if (!_votingActive) revert VotingNotOpen();
        Milestone storage milestone = _milestones[currentMilestone];
        if (block.timestamp <= milestone.votingEnd) revert VotingStillOpen();

        uint128 cast = milestone.votesFor + milestone.votesAgainst;
        bool quorumReached = uint256(cast) * 2 >= totalPledged;

        if (!quorumReached) {
            if (!_extended) {
                _extended = true;
                milestone.votingEnd = uint64(block.timestamp + VOTING_PERIOD);
                emit VotingExtended(currentMilestone, milestone.votingEnd);
                return;
            }
            _failMilestone(milestone);
            return;
        }

        if (milestone.votesFor > milestone.votesAgainst) {
            milestone.approved = true;
            _votingActive = false;
            emit MilestoneApproved(currentMilestone, milestone.votesFor, milestone.votesAgainst);
        } else {
            _failMilestone(milestone);
        }
    }

    /// @notice Creator withdraws an approved milestone's share. The last share absorbs rounding dust.
    function withdrawMilestone() external nonReentrant onlyCreator {
        if (_state != State.Active) revert CampaignNotActive();
        Milestone storage milestone = _milestones[currentMilestone];
        if (!milestone.approved) revert MilestoneNotApproved();
        if (milestone.withdrawn) revert AlreadyWithdrawn();

        uint128 amount;
        if (currentMilestone + 1 == _milestones.length) {
            amount = totalPledged - released;
        } else {
            amount = uint128((uint256(totalPledged) * milestone.percentage) / 100);
        }

        // Effects before the token interaction (CEI).
        milestone.withdrawn = true;
        released += amount;
        uint8 idx = currentMilestone;
        unchecked {
            currentMilestone = idx + 1;
        }
        if (currentMilestone == _milestones.length) {
            _state = State.Completed;
        }
        emit MilestoneWithdrawn(idx, amount);

        IERC20(token).safeTransfer(creator, amount);
    }

    /// @notice Pull-based refund for a failed (full) or cancelled (proportional) campaign.
    function claimRefund() external nonReentrant {
        State state = currentState();
        if (state != State.Failed && state != State.Cancelled) revert RefundNotAvailable();
        if (refundClaimed[msg.sender]) revert RefundAlreadyClaimed();

        uint128 pledged = pledges[msg.sender];
        if (pledged == 0) revert NothingToRefund();

        uint128 amount = state == State.Failed
            ? pledged
            : uint128((uint256(pledged) * unreleasedAtCancel) / totalPledged);
        if (amount == 0) revert NothingToRefund();

        // Effects before the token interaction (CEI).
        refundClaimed[msg.sender] = true;
        emit RefundClaimed(msg.sender, amount);

        IERC20(token).safeTransfer(msg.sender, amount);
    }

    function getMilestones() external view returns (Milestone[] memory) {
        return _milestones;
    }

    function hasVoted(uint256 milestoneIdx, address voter) external view returns (bool) {
        return _votes[milestoneIdx][voter];
    }

    function getSummary() external view returns (Summary memory) {
        return
            Summary({
                title: title,
                creator: creator,
                token: token,
                goal: goal,
                deadline: deadline,
                totalPledged: totalPledged,
                state: currentState(),
                milestoneCount: uint8(_milestones.length),
                currentMilestone: currentMilestone
            });
    }

    function _settleFunding() private {
        if (_state != State.Funding) return;
        if (totalPledged >= goal) {
            _state = State.Active;
        } else if (block.timestamp > deadline) {
            _state = State.Failed;
        } else {
            revert FundingNotEnded();
        }
    }

    function _failMilestone(Milestone storage milestone) private {
        _votingActive = false;
        _state = State.Cancelled;
        unreleasedAtCancel = totalPledged - released;
        emit MilestoneFailed(currentMilestone, milestone.votesFor, milestone.votesAgainst);
        emit CampaignCancelled(unreleasedAtCancel);
    }

    function _toUint128(uint256 value) private pure returns (uint128) {
        if (value > type(uint128).max) revert AmountOutOfRange();
        return uint128(value);
    }
}

/// @title Campaign
/// @notice Directly deployed campaign (one contract instance per campaign).
contract Campaign is CampaignCore {
    constructor(
        address token_,
        address creator_,
        string memory title_,
        uint256 goal_,
        uint256 deadline_,
        string[] memory descriptions,
        uint8[] memory percentages
    ) {
        _init(token_, creator_, title_, goal_, deadline_, descriptions, percentages);
    }
}
