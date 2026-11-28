# FundChain v2 — Architecture & Interface Contract

Source: `FundChain_Project_Proposal_Corrected.pdf` + Full Web3 & Vercel Deployment Criteria.

## 1. Shared Smart Contract Interface Contract (v2.0)

### `MockStablecoin.sol` (ERC-20, 18 decimals, symbol `FUSD`)
- `mint(address to, uint256 amount)`
- `faucet()` — mints `10_000 * 10**18` FUSD to `msg.sender`
- Standard ERC-20: `approve`, `allowance`, `balanceOf`, `transfer`, `transferFrom`, `decimals`, `symbol`

### `CampaignFactory.sol`
- `createCampaign(string title, string description, uint256 goal, uint256 deadline, string[] milestoneDescriptions, uint8[] milestonePercentages) external returns (address)`
- `getCampaigns() external view returns (address[])`
- `getCampaignCount() external view returns (uint256)`
- Event: `CampaignCreated(address indexed campaign, address indexed creator, string title, uint256 goal, uint256 deadline)`

### `Campaign.sol`
- `enum State { Funding, Failed, Active, Completed, Cancelled }` (0..4)
- `struct Milestone { string description; uint8 percentage; string proof; bytes32 proofHash; uint64 votingDeadline; uint256 votesFor; uint256 votesAgainst; bool extended; bool approved; bool withdrawn; }`
- Public getters: `token()`, `creator()`, `title()`, `description()`, `goal()`, `deadline()`, `totalPledged()`, `contributorCount()`, `currentMilestone()`, `currentState()`, `getMilestones()`, `pledges(address)`, `refundClaimed(address)`, `hasVoted(uint256, address)`
- Write functions:
  - `pledge(uint256 amount)`
  - `submitMilestone(string proof, bytes32 proofHash)`
  - `vote(bool approve)`
  - `extendVoting()`
  - `finalizeMilestone()`
  - `withdrawMilestone()`
  - `claimRefund()`
- Events:
  - `Pledged(address indexed contributor, uint256 amount)`
  - `MilestoneSubmitted(uint256 indexed index, string proof, bytes32 proofHash, uint64 votingDeadline)`
  - `Voted(uint256 indexed index, address indexed voter, bool approve, uint256 weight)`
  - `VotingExtended(uint256 indexed index, uint64 newDeadline)`
  - `MilestoneFinalized(uint256 indexed index, bool passed)`
  - `MilestoneWithdrawn(uint256 indexed index, address indexed creator, uint256 amount)`
  - `RefundClaimed(address indexed contributor, uint256 amount)`

## 2. Work Split (2 Parallel Antigravity Hydrogen-Medium Workers)
- **`v2-contracts`:** Root Hardhat TS project, all contracts (`MockStablecoin`, `Campaign`, `CampaignFactory`, `CampaignCloneable`, `CampaignCloneFactory`, `MaliciousToken`), >=20 tests, >=90% coverage, gas report (direct vs clone + 2 optimizations), Slither/security report, `scripts/deploy.ts`, `docs/REPORT.md`, and beginner-friendly root `README.md`.
- **`v2-frontend`:** Premium navy/white/purple React + Vite + JavaScript + `ethers.js` v6 SPA in `frontend/` with all 12 views, MetaMask auth, real on-chain event history, `vercel.json`, `.env.example`, `frontend/AGENTS.md`, `frontend/docs/README.md`, verified with `npm run build`.
