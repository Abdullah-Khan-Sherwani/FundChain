// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Campaign} from "./Campaign.sol";

/// @notice Shared campaign registry so both factories expose the same read API and event.
abstract contract CampaignRegistry {
    address[] private _campaigns;

    event CampaignCreated(
        address indexed campaign,
        address indexed creator,
        string title,
        uint256 goal,
        uint256 deadline
    );

    function getCampaigns() external view returns (address[] memory) {
        return _campaigns;
    }

    function getCampaignCount() external view returns (uint256) {
        return _campaigns.length;
    }

    function _register(
        address campaign,
        address creator,
        string calldata title,
        uint256 goal,
        uint256 deadline
    ) internal {
        _campaigns.push(campaign);
        emit CampaignCreated(campaign, creator, title, goal, deadline);
    }
}

/// @title CampaignFactory
/// @notice Deploys one full Campaign contract per campaign (baseline for the gas comparison).
contract CampaignFactory is CampaignRegistry {
    address public immutable token;

    error InvalidToken();

    constructor(address token_) {
        if (token_ == address(0)) revert InvalidToken();
        token = token_;
    }

    /// @dev Input validation lives in CampaignCore._init so both factories and direct
    ///      deployments share a single source of truth.
    function createCampaign(
        string calldata title,
        string calldata description,
        uint256 goal,
        uint256 deadline,
        string[] calldata milestoneDescriptions,
        uint8[] calldata milestonePercentages
    ) external returns (address campaign) {
        campaign = address(
            new Campaign(
                token,
                msg.sender,
                title,
                description,
                goal,
                deadline,
                milestoneDescriptions,
                milestonePercentages
            )
        );
        _register(campaign, msg.sender, title, goal, deadline);
    }
}
