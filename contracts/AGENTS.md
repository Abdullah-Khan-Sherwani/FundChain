# contracts/ — Agent Guidelines

Inherits all rules from root `AGENTS.md`.

## Architecture
- `MockStablecoin.sol`: Test ERC-20 (`FUSD`, 18 decimals) with `mint` and `faucet` (10,000 FUSD).
- `Campaign.sol`: `CampaignCore` (shared milestone crowdfunding logic) + `Campaign` (direct deployment).
- `CampaignFactory.sol`: `CampaignRegistry` + `CampaignFactory` deploying full `Campaign` instances.
- `CampaignCloneable.sol` & `CampaignCloneFactory.sol`: EIP-1167 minimal-proxy (`Clones.clone`) variant for deployment gas comparison.
- `test/MaliciousToken.sol`: Adversarial ERC-20 for reentrancy tests only.
- `benchmarks/GasBenchmark.sol`: A/B fixtures for custom errors and storage packing benchmarks only.

## Invariants
- Solidity `0.8.24` with `viaIR: true` and optimizer (`runs: 200`).
- All state-changing external functions in `CampaignCore` use `nonReentrant` and Checks-Effects-Interactions.
- Pull-over-push refunds (`claimRefund`) and milestone withdrawals (`withdrawMilestone`); never loop over contributors.
- Keep `Campaign.sol` and `CampaignFactory.sol` external ABIs (`createCampaign`, `submitMilestone`, `extendVoting`, `finalizeMilestone`, `getMilestones`, `getSummary`, `contributorCount`, `currentState`, `pledges`, `refundClaimed`, `hasVoted`) aligned with `docs/PLAN.md`.
