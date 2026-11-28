// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {CampaignCore} from "./Campaign.sol";

/// @title CampaignCloneable
/// @notice EIP-1167 clone target. The implementation contract itself is locked; clones are
///         initialised exactly once through the minimal proxy.
contract CampaignCloneable is CampaignCore {
    constructor() {
        _initialized = true;
    }

    function initialize(
        address token_,
        address creator_,
        string calldata title_,
        string calldata description_,
        uint256 goal_,
        uint256 deadline_,
        string[] calldata descriptions,
        uint8[] calldata percentages
    ) external {
        _init(token_, creator_, title_, description_, goal_, deadline_, descriptions, percentages);
    }
}
