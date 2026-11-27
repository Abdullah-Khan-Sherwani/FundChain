# FundChain Frontend

Single-page React + Vite + TypeScript + `ethers.js` (v6) application for FundChain. Connects directly to Ethereum-compatible networks (Hardhat Local, Sepolia) via MetaMask with no backend server.

## Setup

```sh
cd frontend
npm install
cp .env.example .env
# Fill in VITE_FACTORY_ADDRESS and VITE_TOKEN_ADDRESS (or set them in the UI Settings panel)
npm run dev
```

## Build

```sh
npm run build
```

Runs `tsc --noEmit && vite build` and outputs to `frontend/dist/`.

## Views & Flows

- **Wallet Header (`WalletHeader.tsx`):** Connect MetaMask, view network (`Hardhat Local` / `Sepolia`) and FUSD balance, mint test FUSD via `faucet()`, and configure contract addresses at runtime.
- **Campaign List (`#/`):** Lists campaigns from `CampaignFactory.getCampaigns()` with status badges, progress bars, and time remaining.
- **Create Campaign (`#/create`):** Form for title, goal (FUSD), deadline, and 2–5 milestones summing to 100%.
- **Campaign Detail (`#/campaign/<address>`):**
  - **Pledge:** Two-step `Approve FUSD` → `Pledge FUSD` flow with live allowance display.
  - **Vote:** Weighted contributor voting (`Approve` / `Reject`) and `Finalize / Extend Milestone` after the voting window.
  - **Creator Actions:** Submit milestone proof (`submitMilestone`) and withdraw approved milestone funds (`withdrawMilestone`).
  - **Refund:** Claim proportional refund (`claimRefund`) when a campaign is `Failed` or `Cancelled`.
- **Creator Dashboard (`#/creator`):** Lists campaigns created by the connected wallet for quick management.
