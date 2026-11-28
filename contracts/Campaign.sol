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
        uint8 percentage;
        string proof;
        bytes32 proofHash;
        uint64 votingDeadline;
        uint256 votesFor;
        uint256 votesAgainst;
        bool extended;
        bool approved;
        bool withdrawn;
    }

    struct Summary {
        string title;
        string description;
        address creator;
        address token;
        uint128 goal;
        uint64 deadline;
        uint128 totalPledged;
        uint64 contributorCount;
        State state;
        uint8 milestoneCount;
        uint8 currentMilestone;
    }

    uint64 public constant VOTING_PERIOD = 7 days;

    // --- slot 0 (packed: 20 + 1 + 1 + 1 + 1 + 8 = 32 bytes) ---
    address public token;
    State private _state;
    bool private _votingActive;
    uint8 public currentMilestone;
    bool internal _initialized;
    uint64 public contributorCount;
    // --- slot 1 (packed: 20 + 8 = 28 bytes) ---
    address public creator;
    uint64 public deadline;
    // --- slot 2 (packed: 16 + 16 = 32 bytes) ---
    uint128 public goal;
    uint128 public totalPledged;
    // --- slot 3 (packed: 16 + 16 = 32 bytes) ---
    uint128 public released;
    uint128 public unreleasedAtCancel;

    string public title;
    string public description;
    Milestone[] private _milestones;

    mapping(address account => uint128 amount) public pledges;
    mapping(address account => bool claimed) public refundClaimed;
    mapping(uint256 milestoneIdx => mapping(address voter => bool voted)) private _votes;

    event Pledged(address indexed contributor, uint256 amount, uint256 totalPledged);
    event MilestoneSubmitted(
        uint8 indexed milestoneIdx,
        string proof,
        bytes32 proofHash,
        uint64 votingDeadline
    );
    event Voted(uint8 indexed milestoneIdx, address indexed voter, bool approve, uint256 weight);
    event VotingExtended(uint8 indexed milestoneIdx, uint64 newVotingDeadline);
    event MilestoneFinalized(uint8 indexed milestoneIdx, bool approved);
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
    error QuorumAlreadyReached();
    error VotingAlreadyExtended();
    error QuorumNotReachedCanExtend();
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
        string memory description_,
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
                    percentage: percentages[i],
                    proof: "",
                    proofHash: bytes32(0),
                    votingDeadline: 0,
                    votesFor: 0,
                    votesAgainst: 0,
                    extended: false,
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
        description = description_;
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
        if (pledges[msg.sender] == 0) {
            unchecked {
                ++contributorCount;
            }
        }
        totalPledged += amt;
        pledges[msg.sender] += amt;
        emit Pledged(msg.sender, amount, totalPledged);

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Creator records proof for the current milestone and opens its voting window.
    function submitMilestone(string calldata proof, bytes32 proofHash) external nonReentrant onlyCreator {
        if (bytes(proof).length == 0) revert EmptyProof();
        if (currentMilestone >= _milestones.length) revert AllMilestonesSubmitted();
        if (_milestones[currentMilestone].approved) revert PreviousMilestoneNotWithdrawn();
        if (_votingActive) revert VotingNotOpen();

        _settleFunding();
        if (_state != State.Active) revert CampaignNotActive();

        // Voting weight is frozen from here on: `pledge` requires the Funding state.
        Milestone storage milestone = _milestones[currentMilestone];
        milestone.proof = proof;
        milestone.proofHash = proofHash;
        milestone.votingDeadline = uint64(block.timestamp + VOTING_PERIOD);
        _votingActive = true;

        emit MilestoneSubmitted(currentMilestone, proof, proofHash, milestone.votingDeadline);
    }

    /// @notice Cast a pledge-weighted vote on the current milestone.
    function vote(bool approve) external nonReentrant {
        if (!_votingActive) revert VotingNotOpen();
        Milestone storage milestone = _milestones[currentMilestone];
        if (block.timestamp > milestone.votingDeadline) revert VotingClosed();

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

    /// @notice Extend the voting window once by 7 days if quorum was not reached.
    function extendVoting() external nonReentrant {
        if (!_votingActive) revert VotingNotOpen();
        Milestone storage milestone = _milestones[currentMilestone];
        if (block.timestamp <= milestone.votingDeadline) revert VotingStillOpen();
        if (milestone.extended) revert VotingAlreadyExtended();

        uint256 totalVotesCast = milestone.votesFor + milestone.votesAgainst;
        if (totalVotesCast * 2 >= totalPledged) revert QuorumAlreadyReached();

        milestone.extended = true;
        milestone.votingDeadline = uint64(block.timestamp + VOTING_PERIOD);
        emit VotingExtended(currentMilestone, milestone.votingDeadline);
    }

    /// @notice Close the current vote after its window ends. Approves if quorum and majority pass;
    ///         cancels if majority fails or quorum is still missing after extension.
    function finalizeMilestone() external nonReentrant {
        if (!_votingActive) revert VotingNotOpen();
        Milestone storage milestone = _milestones[currentMilestone];
        if (block.timestamp <= milestone.votingDeadline) revert VotingStillOpen();

        uint256 totalVotesCast = milestone.votesFor + milestone.votesAgainst;
        bool quorumReached = totalVotesCast * 2 >= totalPledged;

        if (!quorumReached && !milestone.extended) {
            revert QuorumNotReachedCanExtend();
        }

        _votingActive = false;
        if (quorumReached && milestone.votesFor > milestone.votesAgainst) {
            milestone.approved = true;
            emit MilestoneFinalized(currentMilestone, true);
        } else {
            _state = State.Cancelled;
            unreleasedAtCancel = totalPledged - released;
            emit MilestoneFinalized(currentMilestone, false);
            emit CampaignCancelled(unreleasedAtCancel);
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
                description: description,
                creator: creator,
                token: token,
                goal: goal,
                deadline: deadline,
                totalPledged: totalPledged,
                contributorCount: contributorCount,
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
        string memory description_,
        uint256 goal_,
        uint256 deadline_,
        string[] memory descriptions,
        uint8[] memory percentages
    ) {
        _init(token_, creator_, title_, description_, goal_, deadline_, descriptions, percentages);
    }
}
