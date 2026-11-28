# FundChain v2 Frontend

Decentralized milestone-escrowed crowdfunding SPA built with **React**, **Vite**, **JavaScript**, and **ethers.js v6**.

## Setup & Local Development

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Environment Variables

| Variable | Description | Default |
| --- | --- | --- |
| `VITE_FACTORY_ADDRESS` | Deployed `CampaignFactory` address | — |
| `VITE_TOKEN_ADDRESS` | Deployed `MockStablecoin` (FUSD) address | — |
| `VITE_CHAIN_ID` | Target chain ID (`11155111` Sepolia or `31337` Hardhat) | `11155111` |

You can also paste contract addresses and switch target network at runtime using the **Settings (⚙)** modal in the navbar without rebuilding.

## Views & Routes

- `/` — Landing Page (hero, protocol stats, MetaMask CTA)
- `/dashboard` — Main Dashboard (protocol metrics, progress bars, user activity, recent tx)
- `/explore` — Explore Campaigns (filterable by state & search)
- `/create` — Create Campaign (2–5 milestones summing to 100%)
- `/campaign/:address` — Campaign Details (milestones timeline, `proofHash`, pledging & voting tabs)
- `/pledge` — 2-Step Token Pledging (`Approve FUSD` → `Pledge FUSD`)
- `/vote` — Milestone Voting (weighted voting, quorum progress, extend/finalize)
- `/creator` — Creator Dashboard (submit proof with auto `keccak256` `proofHash`, finalize, withdraw)
- `/withdraw` — Withdraw Approved Milestone Funds
- `/refunds` — Claim Refunds for `Failed` / `Cancelled` campaigns
- `/history` — On-Chain Transaction History (live contract event queries)

## Vercel Deployment

`vercel.json` configures SPA rewrites (`/(.*) -> /index.html`). Set the Root Directory in Vercel to `frontend` and add the `VITE_*` environment variables.
