# FundChain — Verification, Gas & Security Report

## 1. Test Suite Summary

Command: `npx hardhat test`  
Result: **22 passing** (0 failing) across:
- `test/FundChain.test.ts` (15 tests): `MockStablecoin`, `CampaignFactory` registry & validation, pledging, failed refunds, voting weight freeze, milestone submission, weighted voting, single quorum extension, tie/majority failure, rounding-dust payout & completion, withdrawal guards, proportional cancellation refunds.
- `test/GasComparison.test.ts` (3 tests): Direct vs EIP-1167 clone deployment gas, custom errors vs revert strings, packed vs unpacked storage slots.
- `test/Reentrancy.test.ts` (4 tests): Adversarial `MaliciousToken` reentrancy attempts on `claimRefund()` (Failed & Cancelled), `withdrawMilestone()`, and `pledge()`.

### Scenario Matrix (Expected vs Actual)

| # | Scenario | Expected | Actual | Status |
|---|----------|----------|--------|--------|
| 1 | `MockStablecoin` mint & faucet | `faucet()` mints 10,000 FUSD; `mint()` mints arbitrary amount | Verified in `FundChain.test.ts` | Pass |
| 2 | Factory registration & isolation | Emits `CampaignCreated`, increments count, isolates state/funds | Verified in `FundChain.test.ts` | Pass |
| 3 | Factory input validation | Reverts on zero goal, past deadline, empty title, `<2` or `>5` milestones, mismatch, `0%`, sum `!= 100` | Verified with custom errors | Pass |
| 4 | Pledging & deadline cutoff | Accepts valid pledges; rejects `0` and post-deadline pledges | Verified in `FundChain.test.ts` | Pass |
| 5 | Failed campaign full refund | `Failed` after deadline if `totalPledged < goal`; 100% pull refund; blocks double claim | Verified in `FundChain.test.ts` | Pass |
| 6 | Voting weight freeze | `pledge()` reverts once `submitMilestone()` settles funding to `Active` | Verified in `FundChain.test.ts` | Pass |
| 7 | Milestone submission guards | Creator-only, non-empty proof, requires funding settled & previous milestone withdrawn | Verified in `FundChain.test.ts` | Pass |
| 8 | Weighted contributor voting | Contributors only, one vote per milestone, weighted by pledge, bounded by 7-day window | Verified in `FundChain.test.ts` | Pass |
| 9 | Quorum extension (once) | `<50%` turnout extends window once by 7 days; passes if quorum+majority met, else `Cancelled` | Verified in `FundChain.test.ts` | Pass |
| 10 | Tie / majority rejection | `votesFor <= votesAgainst` cancels campaign and locks `unreleasedAtCancel` | Verified in `FundChain.test.ts` | Pass |
| 11 | Full completion & dust | Last milestone absorbs `totalPledged - released`; transitions to `Completed` | Verified in `FundChain.test.ts` | Pass |
| 12 | Proportional cancel refund | Contributors claim `(pledge * unreleasedAtCancel) / totalPledged` after partial payout | Verified in `FundChain.test.ts` | Pass |
| 13 | Reentrancy protection | `MaliciousToken` callbacks revert with `ReentrancyGuardReentrantCall`; 0 extra tokens drained | Verified in `Reentrancy.test.ts` | Pass |

## 2. Code Coverage (`solidity-coverage` v0.8.17)

Command: `npx hardhat coverage`

| File | % Stmts | % Branch | % Funcs | % Lines | Uncovered Lines |
|------|---------|----------|---------|---------|-----------------|
| `contracts/Campaign.sol` | 98.84 | 88.60 | 93.75 | 99.17 | 314 |
| `contracts/CampaignCloneFactory.sol` | 100.00 | 50.00 | 100.00 | 100.00 | — |
| `contracts/CampaignCloneable.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| `contracts/CampaignFactory.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| `contracts/MockStablecoin.sol` | 100.00 | 100.00 | 100.00 | 100.00 | — |
| **`contracts/` Total** | **98.99** | **87.50** | **96.43** | **99.29** | — |
| **All Files Total** | **96.55** | **84.85** | **97.44** | **97.63** | — |

## 3. Gas Report (`hardhat-gas-reporter`, Solc 0.8.24, optimizer 200, `viaIR: true`)

### Per-Method Gas Usage

| Contract | Method | Min | Max | Avg | Calls |
|----------|--------|-----|-----|-----|-------|
| `Campaign` | `pledge` | 73,808 | 108,657 | 86,643 | 23 |
| `Campaign` | `submitMilestone` | 65,275 | 70,499 | 67,352 | 14 |
| `Campaign` | `vote` | 62,567 | 82,308 | 76,015 | 18 |
| `Campaign` | `finalizeMilestone` | 42,488 | 63,257 | 48,872 | 21 |
| `Campaign` | `withdrawMilestone` | 58,927 | 100,359 | 79,787 | 8 |
| `Campaign` | `claimRefund` | 67,432 | 72,232 | 70,606 | 6 |
| `CampaignFactory` | `createCampaign` | 1,666,415 | 1,736,082 | 1,727,319 | 28 |
| `CampaignCloneFactory` | `createCampaign` | — | — | 357,312 | 2 |

### Direct Deployment vs EIP-1167 Minimal Proxy (`Clones.clone`)

| Deployment Mode | Gas Used (`createCampaign`) | Savings |
|-----------------|-----------------------------|---------|
| Direct (`CampaignFactory`) | 1,683,443 | Baseline |
| EIP-1167 Clone (`CampaignCloneFactory`) | 357,312 | **-1,326,131 gas (-78.8%)** |

### Gas Optimizations (Before vs After)

| Optimization | Before (Gas) | After (Gas) | Savings |
|--------------|--------------|-------------|---------|
| Custom errors vs revert strings (`GasBenchmark`) | 3,093 | 2,994 | -99 gas (-3.2%) on revert + smaller bytecode |
| Storage slot packing (`uint256` x3 vs `uint128`+`uint64`+`uint64`) | 87,987 | 43,977 | **-44,010 gas (-50.0%)** |

## 4. Security & Static Analysis

Slither was not installed in the local Windows environment (`where.exe slither` returned not found). A manual static-analysis audit was performed across all contracts in `contracts/`:

- **Reentrancy:** All state-mutating external functions in `CampaignCore` (`pledge`, `submitMilestone`, `vote`, `finalizeMilestone`, `withdrawMilestone`, `claimRefund`) use OpenZeppelin `ReentrancyGuard` (`nonReentrant`) and strictly follow Checks-Effects-Interactions (CEI). Verified adversarially with `MaliciousToken.sol`.
- **Access Control:** `submitMilestone` and `withdrawMilestone` are gated by `onlyCreator`. `CampaignCloneable` locks the implementation contract in its constructor (`_initialized = true`) so it cannot be hijacked via `initialize()`.
- **Integer Overflow / Underflow:** Compiled with Solidity `0.8.24` built-in checked arithmetic. Explicit range checks (`_toUint128`, `type(uint64).max`) guard downcasted storage fields.
- **Unchecked Transfers:** All ERC-20 transfers use OpenZeppelin `SafeERC20` (`safeTransfer`, `safeTransferFrom`).
- **Denial of Service (DoS):** Pull-over-push pattern for both `withdrawMilestone()` and `claimRefund()`; no loops over unbounded contributor arrays.
- **Sequential Milestone Guard:** Fixed a subtle edge case in `submitMilestone()` so an approved-but-unwithdrawn milestone (`_milestones[currentMilestone].approved`) cannot be overwritten before `withdrawMilestone()` advances `currentMilestone`.
