"""Deploy FundChain contracts to a local Hardhat node or Sepolia testnet."""

import json
import os
from pathlib import Path

from dotenv import load_dotenv
from eth_account import Account
from web3 import Web3

ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = ROOT / "artifacts" / "contracts"


def load_artifact(rel_path: str) -> dict:
    """Load ABI and bytecode from a compiled Hardhat artifact."""
    artifact_path = ARTIFACTS_DIR / rel_path
    if not artifact_path.exists():
        raise FileNotFoundError(
            f"Missing artifact {artifact_path}. Run `npx hardhat compile` first."
        )
    return json.loads(artifact_path.read_text(encoding="utf-8"))


def deploy_contract(w3: Web3, artifact: dict, account, *args) -> tuple[str, object]:
    """Deploy a contract using either a local unlocked account or a PrivateKey account."""
    contract = w3.eth.contract(abi=artifact["abi"], bytecode=artifact["bytecode"])
    constructor = contract.constructor(*args)

    if isinstance(account, str):
        tx_hash = constructor.transact({"from": account})
    else:
        tx = constructor.build_transaction(
            {
                "from": account.address,
                "nonce": w3.eth.get_transaction_count(account.address),
                "chainId": w3.eth.chain_id,
            }
        )
        signed = account.sign_transaction(tx)
        tx_hash = w3.eth.send_raw_transaction(signed.raw_transaction)

    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    if receipt.status != 1:
        raise RuntimeError(f"Deployment failed: {tx_hash.hex()}")
    return receipt.contractAddress, w3.eth.contract(
        address=receipt.contractAddress, abi=artifact["abi"]
    )


def main() -> None:
    load_dotenv(ROOT / ".env")

    rpc_url = os.getenv("RPC_URL") or os.getenv("SEPOLIA_RPC_URL") or "http://127.0.0.1:8545"
    private_key = os.getenv("PRIVATE_KEY", "").strip()

    w3 = Web3(Web3.HTTPProvider(rpc_url))
    if not w3.is_connected():
        raise ConnectionError(f"Could not connect to RPC at {rpc_url}")

    if private_key and not private_key.endswith("0" * 64):
        deployer = Account.from_key(private_key)
        deployer_addr = deployer.address
    else:
        if not w3.eth.accounts:
            raise RuntimeError("No unlocked accounts on RPC and no valid PRIVATE_KEY in .env")
        deployer = w3.eth.accounts[0]
        deployer_addr = deployer

    print(f"Deploying FundChain to chainId={w3.eth.chain_id} ({rpc_url}) with account: {deployer_addr}")

    token_addr, _ = deploy_contract(w3, load_artifact("MockStablecoin.sol/MockStablecoin.json"), deployer)
    factory_addr, _ = deploy_contract(
        w3, load_artifact("CampaignFactory.sol/CampaignFactory.json"), deployer, token_addr
    )
    impl_addr, _ = deploy_contract(
        w3, load_artifact("CampaignCloneable.sol/CampaignCloneable.json"), deployer
    )
    clone_factory_addr, _ = deploy_contract(
        w3,
        load_artifact("CampaignCloneFactory.sol/CampaignCloneFactory.json"),
        deployer,
        token_addr,
        impl_addr,
    )

    print("\nDeployed Contracts:")
    print(f"  MockStablecoin:       {token_addr}")
    print(f"  CampaignFactory:      {factory_addr}")
    print(f"  CampaignCloneable:    {impl_addr}")
    print(f"  CampaignCloneFactory: {clone_factory_addr}")

    print("\nCopy into frontend/.env (or Vercel Environment Variables):")
    print(f"VITE_TOKEN_ADDRESS={token_addr}")
    print(f"VITE_FACTORY_ADDRESS={factory_addr}")


if __name__ == "__main__":
    main()
