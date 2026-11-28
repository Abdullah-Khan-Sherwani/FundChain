# FundChain — Verification, Gas & Security Report

## 1. Test Suite Summary

Command: `pytest -v` (using `web3.py` over JSON-RPC against a local `npx hardhat node`)  
Result: **26 passing** (0 failing) across:
- `tests/test_fundchain.py` (19 tests): `MockStablecoin`, `CampaignFactory` registry & validation, pledging & `contributorCount`, failed refunds, voting weight freeze, milestone submission (`proof` + `proofHash`), weighted voting, explicit `extendVoting()` once, quorum-not-reached guard, tie/majority failure, rounding-dust payout & completion, withdrawal guards, proportional cancellation refunds.
- `tests/test_gas_comparison.py` (3 tests): `CampaignCloneFactory` constructor validation & Direct vs EIP-1167 clone deployment gas, packed vs unpacked storage slots, custom errors vs revert strings.
- `tests/test_reentrancy.py` (4 tests): Adversarial `MaliciousToken` reentrancy attempts on `claimRefund()` (Failed & Cancelled), `withdrawMilestone()`, and `pledge()`.

### Scenario Matrix (Expected vs Actual)

| # | Scenario | Expected | Actual | Status |
|---|----------|----------|--------|--------|
| 1 | `MockStablecoin` mint & faucet | `faucet()` mints 10,000 FUSD; `mint()` mints arbitrary amount | Verified in `test_fundchain.py` | Pass |
| 2 | Factory registration & isolation | Emits `CampaignCreated`, increments count, isolates state/funds/description | Verified in `test_fundchain.py` | Pass |
| 3 | Factory input validation | Reverts on zero goal, past deadline, empty title, `<2` or `>5` milestones, mismatch, `0%`, sum `!= 100` | Verified with custom errors | Pass |
| 4 | Pledging, `contributorCount` & cutoff | Accepts valid pledges, counts unique contributors once; rejects `0` and post-deadline pledges | Verified in `test_fundchain.py` | Pass |
| 5 | Failed campaign full refund | `Failed` after deadline if `totalPledged < goal`; 100% pull refund; blocks double claim | Verified in `test_fundchain.py` | Pass |
| 6 | Voting weight freeze | `pledge()` reverts once `submitMilestone()` settles funding to `Active` | Verified in `test_fundchain.py` | Pass |
| 7 | Milestone submission guards | Creator-only, non-empty proof, stores `proof` & `proofHash`, requires funding settled & previous withdrawn | Verified in `test_fundchain.py` | Pass |
| 8 | Weighted contributor voting | Contributors only, one vote per milestone, weighted by pledge, bounded by 7-day window | Verified in `test_fundchain.py` | Pass |
| 9 | Quorum extension (once) | `finalizeMilestone()` reverts with `QuorumNotReachedCanExtend`; `extendVoting()` extends once by 7 days; passes if quorum+majority met, else `Cancelled` | Verified in `test_fundchain.py` | Pass |
| 10 | Tie / majority rejection | `votesFor <= votesAgainst` emits `MilestoneFinalized(idx, false)`, cancels campaign, locks `unreleasedAtCancel` | Verified in `test_fundchain.py` | Pass |
| 11 | Full completion & dust | Last milestone absorbs `totalPledged - released`; transitions to `Completed` | Verified in `test_fundchain.py` | Pass |
| 12 | Proportional cancel refund | Contributors claim `(pledge * unreleasedAtCancel) / totalPledged` after partial payout | Verified in `test_fundchain.py` | Pass |
| 13 | Reentrancy protection | `MaliciousToken` callbacks revert with `ReentrancyGuardReentrantCall`; 0 extra tokens drained | Verified in `test_reentrancy.py` | Pass |

## 2. Code Coverage (`solidity-coverage` v0.8.17)

Command: `npx hardhat coverage`

| File | % Stmts | % Branch | % Funcs | % Lines | Uncovered Lines |
|------|---------|----------|---------|---------|-----------------|
| `contracts/Campaign.sol` | 100.00 | 88.71 | 100.00 | 100.00 | — |
| `contracts/CampaignCloneFactory.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| `contracts/CampaignCloneable.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| `contracts/CampaignFactory.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| `contracts/MockStablecoin.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| **`contracts/` Total** | **100.00** | **89.23** | **100.00** | **100.00** | — |
| **All Files Total** | **97.46** | **86.62** | **100.00** | **98.27** | `MaliciousToken.sol` 34, 51, 52 |

## 3. Gas Report (`hardhat-gas-reporter`, Solc 0.8.24, optimizer 200, `viaIR: true`)

### Per-Method Gas Usage

| Contract | Method | Min | Max | Avg | Calls |
|----------|--------|-----|-----|-----|-------|
| `Campaign` | `pledge` | 56,887 | 111,846 | 88,433 | 27 |
| `Campaign` | `submitMilestone` | 107,024 | 112,321 | 109,161 | 17 |
| `Campaign` | `vote` | 62,452 | 82,221 | 78,792 | 19 |
| `Campaign` | `extendVoting` | — | — | 63,589 | 3 |
| `Campaign` | `finalizeMilestone` | 46,484 | 66,703 | 61,672 | 18 |
| `Campaign` | `withdrawMilestone` | 58,935 | 102,491 | 81,374 | 8 |
| `Campaign` | `claimRefund` | 67,430 | 72,230 | 70,603 | 6 |
| `CampaignFactory` | `createCampaign` | 1,737,504 | 1,860,971 | 1,846,577 | 32 |
| `CampaignCloneFactory` | `createCampaign` | — | — | 375,757 | 2 |

### Direct Deployment vs EIP-1167 Minimal Proxy (`Clones.clone`)

| Deployment Mode | Gas Used (`createCampaign`) | Savings |
|-----------------|-----------------------------|---------|
| Direct (`CampaignFactory`) | 1,754,508 | Baseline |
| EIP-1167 Clone (`CampaignCloneFactory`) | 375,757 | **-1,378,751 gas (-78.6%)** |

### Gas Optimizations (Before vs After)

| Optimization | Before (Gas) | After (Gas) | Savings |
|--------------|--------------|-------------|---------|
| Custom errors vs revert strings (`GasBenchmark`) | 3,093 | 2,994 | -99 gas (-3.2%) on revert + smaller bytecode |
| Storage slot packing (`uint256` x3 vs `uint128`+`uint64`+`uint64`) | 87,987 | 43,977 | **-44,010 gas (-50.0%)** |

## 4. Security & Static Analysis

Slither was not installed in the local Windows environment (`slither` command not found). A manual static-analysis audit was performed across all contracts in `contracts/`:

- **Reentrancy:** All state-mutating external functions in `CampaignCore` (`pledge`, `submitMilestone`, `vote`, `extendVoting`, `finalizeMilestone`, `withdrawMilestone`, `claimRefund`) use OpenZeppelin `ReentrancyGuard` (`nonReentrant`) and strictly follow Checks-Effects-Interactions (CEI). Verified adversarially with `MaliciousToken.sol`.
- **Access Control:** `submitMilestone` and `withdrawMilestone` are gated by `onlyCreator`. `CampaignCloneable` locks the implementation contract in its constructor (`_initialized = true`) so it cannot be hijacked via `initialize()`.
- **Integer Overflow / Underflow:** Compiled with Solidity `0.8.24` built-in checked arithmetic. Explicit range checks (`_toUint128`, `type(uint64).max`) guard downcasted storage fields.
- **Unchecked Transfers:** All ERC-20 transfers use OpenZeppelin `SafeERC20` (`safeTransfer`, `safeTransferFrom`).
- **Denial of Service (DoS):** Pull-over-push pattern for both `withdrawMilestone()` and `claimRefund()`; no loops over unbounded contributor arrays.
- **Sequential Milestone Guard:** `submitMilestone()` checks `_milestones[currentMilestone].approved` so an approved-but-unwithdrawn milestone cannot be overwritten before `withdrawMilestone()` advances `currentMilestone`.
