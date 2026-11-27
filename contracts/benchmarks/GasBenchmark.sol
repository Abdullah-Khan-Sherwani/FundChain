// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice A/B fixtures for the gas optimisations applied in Campaign. Not used in production.

/// Before: revert reason string. Revert data is long, so memory expansion and return-data
/// copying cost more gas.
contract RevertStrings {
    function check(uint256 value) external pure {
        require(value > 0, "FundChain: amount must be greater than zero");
    }
}

/// After: custom error. Revert data is a 4-byte selector.
contract RevertCustomError {
    error InvalidAmount();

    function check(uint256 value) external pure {
        if (value == 0) revert InvalidAmount();
    }
}

/// Measures the gas a failing external call consumes while keeping the outer transaction
/// successful, so the cost of revert data is observable in a receipt.
contract GasMeter {
    error CallSucceeded();

    function measureRevert(address target, bytes calldata data) external returns (uint256 gasUsed) {
        uint256 before = gasleft();
        (bool ok, ) = target.call(data);
        gasUsed = before - gasleft();
        if (ok) revert CallSucceeded();
    }
}

/// Before: three uint256 slots.
contract UnpackedStorage {
    uint256 public a;
    uint256 public b;
    uint256 public c;

    function set(uint256 a_, uint256 b_, uint256 c_) external {
        a = a_;
        b = b_;
        c = c_;
    }
}

/// After: three small values packed into one slot.
contract PackedStorage {
    uint128 public a;
    uint64 public b;
    uint64 public c;

    function set(uint128 a_, uint64 b_, uint64 c_) external {
        a = a_;
        b = b_;
        c = c_;
    }
}
