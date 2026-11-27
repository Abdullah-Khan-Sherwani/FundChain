# frontend/AGENTS.md

Guidelines for the `frontend/` React + Vite + ethers.js (v6) SPA.

## Scope & Architecture
- Pure client-side SPA with **no backend server**; all reads and writes go through MetaMask (`window.ethereum`) and `ethers.js` v6.
- Keep all frontend code inside `frontend/`. Do not modify root Hardhat contracts, tests, or deployment scripts from here.
- `src/contracts/abis.ts` is the single source of truth for contract ABIs (`MockStablecoin`, `CampaignFactory`, `Campaign`). Keep it aligned with Solidity interfaces.
- `src/contracts/config.tsx` reads `VITE_FACTORY_ADDRESS` and `VITE_TOKEN_ADDRESS` from `import.meta.env`, with runtime overrides persisted in `localStorage`.

## Conventions
- TypeScript `strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.
- Keep UI simple and dependency-free (plain CSS in `src/styles.css`, hash routing via `src/lib/useHashRoute.ts`).
- Decode contract custom errors and wallet rejections in `src/lib/errors.ts` so users see readable messages.
- Never commit `.env`, secrets, or `node_modules/`. Only `.env.example` belongs in git.

## Verification
- Run `npm run build` (`tsc --noEmit && vite build`) inside `frontend/` after edits and confirm zero errors.
