// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MockStablecoin
/// @notice Freely mintable ERC-20 used for pledges on test networks.
contract MockStablecoin is ERC20 {
    uint256 public constant FAUCET_AMOUNT = 10_000 * 10 ** 18;

    constructor() ERC20("FundChain USD", "FUSD") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function faucet() external {
        _mint(msg.sender, FAUCET_AMOUNT);
    }
}
