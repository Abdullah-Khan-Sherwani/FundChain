// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title MaliciousToken
/// @notice Adversarial ERC-20 that re-enters the campaign while a transfer is in flight.
/// @dev The callback's revert is bubbled up, so a blocked re-entry fails the whole outer call.
contract MaliciousToken is ERC20 {
    address public target;
    bytes public payload;
    bool public attackOnTransfer;
    bool public attackOnTransferFrom;
    bool public attacked;

    event AttackSucceeded();

    constructor() ERC20("Malicious Token", "EVL") {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setAttack(address target_, bytes calldata payload_, bool onTransfer, bool onTransferFrom) external {
        target = target_;
        payload = payload_;
        attackOnTransfer = onTransfer;
        attackOnTransferFrom = onTransferFrom;
    }

    function transfer(address to, uint256 value) public override returns (bool) {
        bool ok = super.transfer(to, value);
        _maybeAttack(attackOnTransfer);
        return ok;
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        bool ok = super.transferFrom(from, to, value);
        _maybeAttack(attackOnTransferFrom);
        return ok;
    }

    function _maybeAttack(bool enabled) private {
        if (!enabled || target == address(0)) return;
        (bool ok, bytes memory ret) = target.call(payload);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(ret, 32), mload(ret))
            }
        }
        attacked = true;
        emit AttackSucceeded();
    }
}
