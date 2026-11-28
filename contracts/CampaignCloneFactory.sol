// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Clones} from "@openzeppelin/contracts/proxy/Clones.sol";
import {CampaignCloneable} from "./CampaignCloneable.sol";
import {CampaignRegistry} from "./CampaignFactory.sol";

/// @title CampaignCloneFactory
/// @notice Deploys campaigns as EIP-1167 minimal proxies pointing at one shared implementation.
contract CampaignCloneFactory is CampaignRegistry {
    using Clones for address;

    address public immutable token;
    address public immutable implementation;

    error InvalidToken();
    error InvalidImplementation();

    constructor(address token_, address implementation_) {
        if (token_ == address(0)) revert InvalidToken();
        if (implementation_ == address(0)) revert InvalidImplementation();
        token = token_;
        implementation = implementation_;
    }

    function createCampaign(
        string calldata title,
        string calldata description,
        uint256 goal,
        uint256 deadline,
        string[] calldata milestoneDescriptions,
        uint8[] calldata milestonePercentages
    ) external returns (address campaign) {
        campaign = implementation.clone();
        CampaignCloneable(campaign).initialize(
            token,
            msg.sender,
            title,
            description,
            goal,
            deadline,
            milestoneDescriptions,
            milestonePercentages
        );
        _register(campaign, msg.sender, title, goal, deadline);
    }
}
