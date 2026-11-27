# FundChain — Project Plan & Specification

Source: `FundChain_Project_Proposal_Corrected.pdf` (Oct 26, 2026)  
Group: Ahmed Farooqui (24K-5548), Ammar Hassan (24F-5539), Sameed ur Rehman (24K-5594), Faiiz Farhad (24K-5605), Tashif (24K-5603)

## 1. Aim
Build and evaluate **FundChain**, a multi-campaign decentralized crowdfunding platform on Ethereum-compatible networks (local Hardhat + Sepolia testnet) where ERC-20 pledges are released in milestone stages upon weighted contributor voting, and eligible contributors can claim pull-based refunds if a campaign fails or is cancelled.

## 2. Tech Stack
- **Smart Contracts:** Solidity `0.8.x`, OpenZeppelin Contracts (`ERC20`, `SafeERC20`, `ReentrancyGuard`, `Clones`)
- **Tooling & Tests:** Hardhat (TypeScript), Mocha + Chai, `solidity-coverage`, `hardhat-gas-reporter`, Slither
- **Frontend:** React + Vite + `ethers.js` (v6), MetaMask wallet integration, no backend server
- **Networks:** Local Hardhat node + Sepolia deployment scripts (`.env.example` for `SEPOLIA_RPC_URL`, `PRIVATE_KEY`, `ETHERSCAN_API_KEY`; never commit secrets)

## 3. On-Chain Architecture & Rules
1. **`MockStablecoin` (ERC-20):** Test stablecoin for all pledges; freely mintable on test networks (faucet/mint function for testing and UI).
2. **`CampaignFactory`:**
   - `createCampaign(title, goal, deadline, milestoneDescriptions, milestonePercentages)` — anyone can call.
   - Validates: `goal > 0`, `deadline > block.timestamp`, `2 <= milestones.length <= 5`, percentages each `> 0` and sum to `100`.
   - Deploys independent `Campaign` contracts, keeps a registry (`getCampaigns()`, `getCampaignCount()`), emits `CampaignCreated`.
   - Also provide a minimal-proxy (`Clones`) factory variant (or benchmark contract) to compare direct deployment vs EIP-1167 clone deployment gas costs.
3. **`Campaign`:**
   - **Immutable parameters:** creator, title, goal, deadline, milestone plan (cannot be changed after deployment; no protocol fee).
   - **Lifecycle states:**
     - `Funding`: open until `deadline`; `pledge(amount)` pulls ERC-20 via `SafeERC20.safeTransferFrom` and records contributor balance.
     - `Failed`: `block.timestamp > deadline` and `totalPledged < goal`; contributors call `claimRefund()` for full refund.
     - `Active`: `totalPledged >= goal` (after funding ends / goal met); voting weight is fixed once funding ends so late pledges cannot swing votes.
     - `Completed`: all milestones approved and paid.
     - `Cancelled`: a milestone vote failed; remaining unreleased balance is refunded proportionally via `claimRefund()`.
   - **Milestone voting (2–5 milestones, sum = 100%):**
     - `submitMilestone(proof)` (creator only): records off-chain proof link/hash and opens a 7-day voting window for the next milestone.
     - `vote(approve)` (contributors only): one vote per contributor per milestone, weighted by pledged amount.
     - `finalizeMilestone()` (anyone, after voting window):
       - Passes if quorum (`>= 50%` of total pledged weight voted) AND majority (`votesFor > votesAgainst`, i.e., `> 50%` of votes cast are in favour).
       - If no quorum is reached at end of window, the vote may be extended **once** (another 7 days); if still no quorum after extension, it counts as failed.
       - If failed: campaign transitions to `Cancelled` and unreleased funds become proportionally refundable.
     - `withdrawMilestone()` (creator only): transfers approved milestone's share to creator (CEI + `ReentrancyGuard`).
     - `claimRefund()` (contributors): pull-over-push refund of caller's unreleased share (CEI + `ReentrancyGuard`; never loops over contributors).
   - **Security:** `ReentrancyGuard`, Checks-Effects-Interactions, `SafeERC20`, pull-over-push, strict access-control modifiers, custom errors, storage packing.

## 4. Testing, Security & Gas Deliverables
- **Hardhat Test Suite (TypeScript, Mocha/Chai):**
  - At least **20 automated test cases** covering all 12 proposal scenarios plus edge cases (quorum extension once then fail, multi-milestone completion, proportional refund after partial milestone payout, factory registry isolation, input validation, etc.).
  - **Adversarial Reentrancy Tests:** Malicious ERC-20 / attacker contract attempting reentrant calls on `claimRefund()` and `withdrawMilestone()` — must fail with no extra tokens leaving the contract.
  - **Coverage:** `>= 90%` line coverage via `solidity-coverage`.
- **Gas Report:**
  - `hardhat-gas-reporter` output for every public function.
  - Direct deployment vs EIP-1167 minimal-proxy (`Clones`) deployment comparison.
  - Before-and-after table for at least **2 gas optimizations** (e.g., custom errors instead of revert strings, storage variable packing).
- **Static Analysis:**
  - Slither report (or documented findings/fixes if Slither is run locally).

## 5. Web Front-End (`frontend/`)
Single-page React + Vite + `ethers.js` app connecting to MetaMask (no backend):
- **Campaign list:** browse all campaigns from factory with progress bars, status badges, and time remaining.
- **Campaign detail:** goal, total pledged, milestones, proof links, vote tallies, and user's own pledge.
- **Create campaign:** title, goal, deadline, 2–5 milestones summing to 100%, sends factory tx.
- **Pledge:** two-step approve + pledge flow clearly explained in UI (+ test token faucet button for MockStablecoin).
- **Vote:** approve/reject current milestone for connected contributor wallet, plus finalize/extend trigger.
- **Creator dashboard:** submit milestone proof and withdraw approved milestone funds.
- **Refund:** claim refund when campaign is `Failed` or `Cancelled`.
- Clear transaction status and readable error messages. Basic, clean UI.

## 6. Work Split (2 Parallel OpenCode Workers)
- **Worker 1 (`contracts-and-tests`):** Hardhat TypeScript workspace, `MockStablecoin`, `Campaign`, `CampaignFactory` + EIP-1167 clone variant, malicious reentrancy attacker contract, 20+ tests, `>=90%` coverage, gas report (direct vs clone + 2 optimizations before/after), Slither analysis, deployment scripts (local + Sepolia), and `docs/REPORT.md` (test results, coverage, gas table, security/Slither report).
- **Worker 2 (`frontend`):** React + Vite + `ethers.js` SPA in `frontend/` implementing all 7 UI views/flows against the exact contract ABIs/signatures, clean minimal design, build verification (`npm run build`), and `frontend/AGENTS.md` + `frontend/docs/`.
