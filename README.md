# FundChain

FundChain is a decentralized crowdfunding platform built on Ethereum. Instead of handing all donated money to a project creator on day one, FundChain locks pledges in a smart contract and releases funds **one milestone at a time**—only after contributors vote to approve the creator's proof of progress.

---

## How FundChain Works (Plain English)

### The Smart Contracts (`contracts/`)
- **`MockStablecoin.sol` (`FUSD`)**: A test stablecoin (like digital dollars) with a built-in `faucet()` button that gives anyone 10,000 FUSD for testing.
- **`CampaignFactory.sol`**: The registry that lets anyone launch a new crowdfunding campaign with a title, description, funding goal, deadline, and 2–5 milestones whose percentages add up to 100%.
- **`Campaign.sol`**: Holds all pledged FUSD for a single campaign and enforces the rules automatically:
  1. **Funding**: Contributors pledge FUSD before the deadline. If the goal is not met by the deadline, the campaign becomes **Failed** and everyone can claim a 100% refund.
  2. **Milestone Submission**: Once the goal is met, the creator submits proof (a link + hash) for the next milestone, opening a 7-day voting window and locking voting weights.
  3. **Weighted Voting**: Every contributor gets one vote per milestone, weighted by how much FUSD they pledged.
  4. **Quorum & Extension**: At least 50% of pledged funds must vote for the result to count. If turnout is below 50% when the window ends, anyone can call `extendVoting()` once to add 7 more days.
  5. **Payout or Cancel**: If quorum is met and `Yes > No`, the creator withdraws that milestone's share. If the vote fails (or misses quorum after the extension), the campaign is **Cancelled** and contributors can claim a proportional refund of all remaining funds.
- **`CampaignCloneFactory.sol` & `CampaignCloneable.sol`**: An EIP-1167 minimal-proxy version of the factory that deploys lightweight clones instead of full contract bytecode, cutting campaign creation gas by ~78%.

### The Web App (`frontend/`)
A React + Vite + `ethers.js` single-page app that connects directly to MetaMask (no backend server required). Users can browse campaigns, mint test FUSD from the faucet, approve & pledge tokens, vote on milestones, submit proofs as a creator, and claim refunds.

---

## 1. Prerequisites & Installation

Install [Node.js](https://nodejs.org/) (v18+ or v22+), [Python](https://www.python.org/) (3.11+), and [MetaMask](https://metamask.io/) in your browser.

```bash
# Install Solidity & Hardhat dependencies, then compile contracts (from repo root)
npm install
npx hardhat compile

# Install Python test & deployment dependencies
pip install -r requirements.txt

# Install frontend dependencies
cd frontend
npm install
cd ..
```

Run the Python test suite (`pytest` + `web3.py` against a local Hardhat node):

```bash
pytest -v
```

---

## 2. Local Development (Hardhat + Python + MetaMask)

1. **Start a local Ethereum node** in Terminal 1:
   ```bash
   npx hardhat node
   ```
   This starts a local blockchain at `http://127.0.0.1:8545` (Chain ID `31337`) and prints 20 pre-funded test accounts with private keys.

2. **Deploy the contracts** in Terminal 2:
   ```bash
   python scripts/deploy.py
   ```
   Copy the `VITE_TOKEN_ADDRESS` and `VITE_FACTORY_ADDRESS` printed in the terminal.

3. **Configure and start the frontend**:
   ```bash
   cd frontend
   ```
   Create `frontend/.env` with the two addresses printed above:
   ```env
   VITE_TOKEN_ADDRESS=0x...
   VITE_FACTORY_ADDRESS=0x...
   ```
   Start the dev server:
   ```bash
   npm run dev
   ```

4. **Connect MetaMask to Hardhat Localhost**:
   - Open MetaMask → **Add Network** → **Add a network manually**:
     - **Network Name**: `Hardhat Local`
     - **RPC URL**: `http://127.0.0.1:8545`
     - **Chain ID**: `31337`
     - **Currency Symbol**: `ETH`
   - Import one of the test private keys printed by `npx hardhat node` (never use these keys on mainnet!).
   - In the FundChain web app, click **Get Test FUSD** (faucet) to receive 10,000 FUSD, then create campaigns, pledge, and vote.

---

## 3. Deploying to Sepolia Testnet & Etherscan Verification

1. **Create a `.env` file** in the repository root (copy `.env.example` and never commit `.env`):
   ```env
   SEPOLIA_RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_OR_ALCHEMY_KEY
   PRIVATE_KEY=0xYOUR_TESTNET_WALLET_PRIVATE_KEY
   ETHERSCAN_API_KEY=YOUR_ETHERSCAN_API_KEY
   ```
   Make sure the wallet has some Sepolia ETH from a faucet for gas fees.

2. **Deploy to Sepolia**:
   ```bash
   python scripts/deploy.py
   ```
   (`scripts/deploy.py` reads `SEPOLIA_RPC_URL` and `PRIVATE_KEY` from `.env`, or `RPC_URL` if set.)
   Save the printed `MockStablecoin`, `CampaignFactory`, `CampaignCloneable`, and `CampaignCloneFactory` addresses.

3. **Verify on Etherscan**:
   ```bash
   npx hardhat verify --network sepolia <MOCK_STABLECOIN_ADDRESS>
   npx hardhat verify --network sepolia <CAMPAIGN_FACTORY_ADDRESS> <MOCK_STABLECOIN_ADDRESS>
   npx hardhat verify --network sepolia <CAMPAIGN_CLONEABLE_ADDRESS>
   npx hardhat verify --network sepolia <CAMPAIGN_CLONE_FACTORY_ADDRESS> <MOCK_STABLECOIN_ADDRESS> <CAMPAIGN_CLONEABLE_ADDRESS>
   ```

---

## 4. Deploying the Frontend to Vercel

1. Push your repository to **GitHub**.
2. Go to [vercel.com](https://vercel.com/), click **Add New → Project**, and import your GitHub repository.
3. Under **Root Directory**, click **Edit** and select **`frontend`**.
4. Framework Preset should auto-detect **Vite** (Build Command: `npm run build`, Output Directory: `dist`).
5. Expand **Environment Variables** and add your Sepolia contract addresses:
   - `VITE_TOKEN_ADDRESS` = `<your deployed MockStablecoin address>`
   - `VITE_FACTORY_ADDRESS` = `<your deployed CampaignFactory address>`
6. Click **Deploy**. Once live, switch MetaMask to **Sepolia** and use your hosted FundChain app!

---

## Further Reading
- Project Specification: [docs/PLAN.md](docs/PLAN.md)
- Verification, Coverage, Gas & Security Report: [docs/REPORT.md](docs/REPORT.md)
