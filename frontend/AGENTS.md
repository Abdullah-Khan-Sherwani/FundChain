# AGENTS.md — `frontend/`

Scoped guidelines for the FundChain v2 React + Vite + ethers.js frontend.

## Stack & Structure
- **Framework:** React 18 + Vite 5 + JavaScript (`.jsx` / `.js`), `ethers` v6.
- **No TypeScript, no backend:** All state is read from and written directly to Ethereum/Hardhat/Sepolia via MetaMask (`window.ethereum`).
- **Routing:** History API SPA routing (`src/lib/router.js`) paired with `vercel.json` rewrites.

## Conventions
- Keep ABIs in `src/contracts/abis.js` strictly aligned with the v2.0 `CampaignFactory`, `Campaign`, and `MockStablecoin` contract interfaces.
- Never hardcode deployed addresses or secrets; read defaults from `import.meta.env` (`VITE_FACTORY_ADDRESS`, `VITE_TOKEN_ADDRESS`, `VITE_CHAIN_ID`) and allow runtime overrides via `SettingsModal`.
- Use `parseContractError` (`src/lib/errors.js`) for all contract error feedback.
- Verify `npm run build` passes with 0 errors before committing.
