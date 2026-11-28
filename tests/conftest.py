"""Shared pytest fixtures and web3/Hardhat JSON-RPC helpers for FundChain."""

import json
import os
import shutil
import socket
import subprocess
import time
from functools import lru_cache
from pathlib import Path

import pytest
from web3 import Web3
from web3.exceptions import ContractCustomError, ContractLogicError, Web3RPCError

ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = ROOT / "artifacts" / "contracts"

ONE_DAY = 86_400
SEVEN_DAYS = 7 * ONE_DAY
ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"
DEFAULT_DESC = "Community-funded solar microgrid deployment"
PROOF_HASH = Web3.keccak(text="ipfs://proof-doc")


def parse_fusd(amount: int | float) -> int:
    """Convert whole FUSD tokens to 18-decimal base units."""
    return int(amount * 10**18)


@lru_cache(maxsize=32)
def load_artifact(rel_path: str) -> dict:
    """Load a compiled Hardhat JSON artifact (cached across tests)."""
    path = ARTIFACTS_DIR / rel_path
    if not path.exists():
        raise FileNotFoundError(f"Missing artifact {path}. Run `npx hardhat compile` first.")
    return json.loads(path.read_text(encoding="utf-8"))


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


@pytest.fixture(scope="session")
def hardhat_rpc_url():
    """Start a local Hardhat node for the test session and tear it down afterwards."""
    port = _free_port()
    npx = shutil.which("npx") or "npx"
    proc = subprocess.Popen(
        [npx, "hardhat", "node", "--port", str(port)],
        cwd=str(ROOT),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        shell=(os.name == "nt"),
    )
    url = f"http://127.0.0.1:{port}"
    probe = Web3(Web3.HTTPProvider(url))
    deadline = time.monotonic() + 30.0
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Hardhat node exited prematurely with code {proc.returncode}")
        try:
            if probe.is_connected() and probe.eth.block_number >= 0:
                break
        except Exception:
            pass
        time.sleep(0.25)
    else:
        proc.terminate()
        raise TimeoutError(f"Hardhat node did not become ready at {url}")

    try:
        yield url
    finally:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        else:
            proc.terminate()
            proc.wait(timeout=5)


@pytest.fixture(scope="session")
def _session_w3(hardhat_rpc_url: str) -> Web3:
    return Web3(Web3.HTTPProvider(hardhat_rpc_url))


@pytest.fixture
def w3(_session_w3: Web3):
    """Web3 instance with per-test EVM snapshot/revert isolation."""
    snap_id = _session_w3.provider.make_request("evm_snapshot", [])["result"]
    try:
        yield _session_w3
    finally:
        _session_w3.provider.make_request("evm_revert", [snap_id])


@pytest.fixture
def accounts(w3: Web3) -> dict[str, str]:
    """Named test accounts matching the FundChain test roles."""
    addrs = w3.eth.accounts
    return {
        "creator": addrs[0],
        "alice": addrs[1],
        "bob": addrs[2],
        "carol": addrs[3],
        "outsider": addrs[4],
    }


def deploy(w3: Web3, rel_path: str, *args, sender: str | None = None):
    """Deploy a contract from its Hardhat artifact and return (contract, receipt)."""
    artifact = load_artifact(rel_path)
    factory = w3.eth.contract(abi=artifact["abi"], bytecode=artifact["bytecode"])
    tx_hash = factory.constructor(*args).transact({"from": sender or w3.eth.accounts[0]})
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    assert receipt.status == 1
    return w3.eth.contract(address=receipt.contractAddress, abi=artifact["abi"]), receipt


def get_contract(w3: Web3, rel_path: str, address: str):
    """Attach a Web3 contract instance to an existing address."""
    artifact = load_artifact(rel_path)
    return w3.eth.contract(address=address, abi=artifact["abi"])


def latest_timestamp(w3: Web3) -> int:
    """Return the latest block timestamp."""
    return int(w3.eth.get_block("latest")["timestamp"])


def time_travel(w3: Web3, seconds: int) -> int:
    """Advance EVM block timestamp by `seconds` and mine a block."""
    w3.provider.make_request("evm_increaseTime", [seconds])
    w3.provider.make_request("evm_mine", [])
    return latest_timestamp(w3)


def _error_selector(abi: list, error_name: str) -> str:
    """Compute the 0x-prefixed 4-byte selector for a Solidity custom error in an ABI."""
    for item in abi:
        if item.get("type") == "error" and item.get("name") == error_name:
            inputs = ",".join(inp["type"] for inp in item.get("inputs", []))
            sig = f"{error_name}({inputs})"
            return "0x" + Web3.keccak(text=sig)[:4].hex()
    raise ValueError(f"Custom error {error_name!r} not found in ABI")


def assert_reverts_with_error(contract_or_abi, error_name: str, action) -> None:
    """Assert that executing `action()` reverts with the expected Solidity custom error."""
    abi = contract_or_abi if isinstance(contract_or_abi, list) else contract_or_abi.abi
    selector = _error_selector(abi, error_name)

    with pytest.raises((ContractCustomError, ContractLogicError, Web3RPCError, ValueError)) as exc_info:
        action()

    exc = exc_info.value
    parts = [str(exc)]
    if hasattr(exc, "data") and exc.data is not None:
        parts.append(str(exc.data))
    for arg in getattr(exc, "args", ()):
        parts.append(str(arg))
    combined = " ".join(parts).lower()

    assert selector.lower() in combined or error_name.lower() in combined, (
        f"Expected custom error {error_name} ({selector}), got: {combined}"
    )


@pytest.fixture
def env(w3: Web3, accounts: dict[str, str]):
    """Deploy MockStablecoin and CampaignFactory and mint 100,000 FUSD to alice, bob, carol."""
    token, _ = deploy(w3, "MockStablecoin.sol/MockStablecoin.json", sender=accounts["creator"])
    factory, _ = deploy(
        w3, "CampaignFactory.sol/CampaignFactory.json", token.address, sender=accounts["creator"]
    )
    for role in ("alice", "bob", "carol"):
        tx = token.functions.mint(accounts[role], parse_fusd(100_000)).transact(
            {"from": accounts["creator"]}
        )
        w3.eth.wait_for_transaction_receipt(tx)

    return {"w3": w3, "accounts": accounts, "token": token, "factory": factory}


def create_default_campaign(
    env: dict,
    goal: int | None = None,
    duration: int = 14 * ONE_DAY,
    descriptions: list[str] | None = None,
    percentages: list[int] | None = None,
    creator: str | None = None,
):
    """Create a campaign via CampaignFactory and return its Campaign contract instance."""
    w3 = env["w3"]
    factory = env["factory"]
    sender = creator or env["accounts"]["creator"]
    deadline = latest_timestamp(w3) + duration
    tx_hash = factory.functions.createCampaign(
        "Solar Microgrid",
        DEFAULT_DESC,
        goal if goal is not None else parse_fusd(1000),
        deadline,
        descriptions or ["Prototype", "Beta", "Launch"],
        percentages or [20, 30, 50],
    ).transact({"from": sender})
    receipt = w3.eth.wait_for_transaction_receipt(tx_hash)
    events = factory.events.CampaignCreated().process_receipt(receipt)
    campaign_addr = events[0]["args"]["campaign"]
    return get_contract(w3, "Campaign.sol/Campaign.json", campaign_addr)


def pledge_as(env: dict, campaign, user_addr: str, amount: int) -> None:
    """Approve and pledge `amount` FUSD from `user_addr` to `campaign`."""
    w3 = env["w3"]
    token = env["token"]
    w3.eth.wait_for_transaction_receipt(
        token.functions.approve(campaign.address, amount).transact({"from": user_addr})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.pledge(amount).transact({"from": user_addr})
    )
