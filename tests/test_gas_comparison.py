"""Gas comparison tests: EIP-1167 clones, storage packing, and custom errors."""

from conftest import (
    ONE_DAY,
    PROOF_HASH,
    SEVEN_DAYS,
    ZERO_ADDRESS,
    assert_reverts_with_error,
    deploy,
    get_contract,
    latest_timestamp,
    load_artifact,
    parse_fusd,
    time_travel,
)


def test_clone_factory_constructor_and_direct_vs_eip1167_gas(w3, accounts):
    creator, alice = accounts["creator"], accounts["alice"]
    clone_factory_abi = load_artifact("CampaignCloneFactory.sol/CampaignCloneFactory.json")["abi"]

    assert_reverts_with_error(
        clone_factory_abi,
        "InvalidToken",
        lambda: deploy(
            w3,
            "CampaignCloneFactory.sol/CampaignCloneFactory.json",
            ZERO_ADDRESS,
            ZERO_ADDRESS,
            sender=creator,
        ),
    )

    token, _ = deploy(w3, "MockStablecoin.sol/MockStablecoin.json", sender=creator)
    assert_reverts_with_error(
        clone_factory_abi,
        "InvalidImplementation",
        lambda: deploy(
            w3,
            "CampaignCloneFactory.sol/CampaignCloneFactory.json",
            token.address,
            ZERO_ADDRESS,
            sender=creator,
        ),
    )

    direct_factory, _ = deploy(
        w3, "CampaignFactory.sol/CampaignFactory.json", token.address, sender=creator
    )
    impl, _ = deploy(w3, "CampaignCloneable.sol/CampaignCloneable.json", sender=creator)

    # Implementation contract itself is locked against initialization.
    assert_reverts_with_error(
        impl,
        "AlreadyInitialized",
        lambda: impl.functions.initialize(
            token.address,
            creator,
            "Locked",
            "Locked description",
            parse_fusd(100),
            latest_timestamp(w3) + ONE_DAY,
            ["A", "B"],
            [50, 50],
        ).transact({"from": creator}),
    )

    clone_factory, _ = deploy(
        w3,
        "CampaignCloneFactory.sol/CampaignCloneFactory.json",
        token.address,
        impl.address,
        sender=creator,
    )

    deadline = latest_timestamp(w3) + 14 * ONE_DAY
    direct_receipt = w3.eth.wait_for_transaction_receipt(
        direct_factory.functions.createCampaign(
            "Direct Campaign", "Direct desc", parse_fusd(1000), deadline, ["M1", "M2"], [40, 60]
        ).transact({"from": creator})
    )
    clone_receipt = w3.eth.wait_for_transaction_receipt(
        clone_factory.functions.createCampaign(
            "Clone Campaign", "Clone desc", parse_fusd(1000), deadline, ["M1", "M2"], [40, 60]
        ).transact({"from": creator})
    )

    direct_gas = direct_receipt["gasUsed"]
    clone_gas = clone_receipt["gasUsed"]
    print(f"\n    Direct CampaignFactory.createCampaign gas: {direct_gas}")
    print(f"    Clone  CampaignCloneFactory.createCampaign gas: {clone_gas}")
    assert clone_gas < direct_gas // 3

    # Verify cloned campaign works end-to-end.
    clones = clone_factory.functions.getCampaigns().call()
    clone_campaign = get_contract(w3, "CampaignCloneable.sol/CampaignCloneable.json", clones[0])
    w3.eth.wait_for_transaction_receipt(
        token.functions.mint(alice, parse_fusd(1000)).transact({"from": creator})
    )
    w3.eth.wait_for_transaction_receipt(
        token.functions.approve(clones[0], parse_fusd(1000)).transact({"from": alice})
    )
    w3.eth.wait_for_transaction_receipt(
        clone_campaign.functions.pledge(parse_fusd(1000)).transact({"from": alice})
    )
    w3.eth.wait_for_transaction_receipt(
        clone_campaign.functions.submitMilestone("ipfs://clone-m0", PROOF_HASH).transact(
            {"from": creator}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        clone_campaign.functions.vote(True).transact({"from": alice})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        clone_campaign.functions.finalizeMilestone().transact({"from": creator})
    )
    w3.eth.wait_for_transaction_receipt(
        clone_campaign.functions.withdrawMilestone().transact({"from": creator})
    )
    assert token.functions.balanceOf(creator).call() == parse_fusd(400)


def test_storage_packing_gas_savings(w3, accounts):
    unpacked, _ = deploy(
        w3, "benchmarks/GasBenchmark.sol/UnpackedStorage.json", sender=accounts["creator"]
    )
    packed, _ = deploy(
        w3, "benchmarks/GasBenchmark.sol/PackedStorage.json", sender=accounts["creator"]
    )

    r_unpacked = w3.eth.wait_for_transaction_receipt(
        unpacked.functions.set(100, 200, 300).transact({"from": accounts["creator"]})
    )
    r_packed = w3.eth.wait_for_transaction_receipt(
        packed.functions.set(100, 200, 300).transact({"from": accounts["creator"]})
    )

    print(
        f"\n    UnpackedStorage.set gas: {r_unpacked['gasUsed']} | PackedStorage.set gas: {r_packed['gasUsed']}"
    )
    assert r_packed["gasUsed"] < r_unpacked["gasUsed"]


def test_custom_errors_vs_revert_strings_gas(w3, accounts):
    str_contract, _ = deploy(
        w3, "benchmarks/GasBenchmark.sol/RevertStrings.json", sender=accounts["creator"]
    )
    err_contract, _ = deploy(
        w3, "benchmarks/GasBenchmark.sol/RevertCustomError.json", sender=accounts["creator"]
    )
    meter, _ = deploy(
        w3, "benchmarks/GasBenchmark.sol/GasMeter.json", sender=accounts["creator"]
    )

    data_str = str_contract.encode_abi("check", [0])
    data_err = err_contract.encode_abi("check", [0])

    gas_str = meter.functions.measureRevert(str_contract.address, data_str).call()
    gas_err = meter.functions.measureRevert(err_contract.address, data_err).call()
    print(f"\n    RevertStrings gas: {gas_str} | RevertCustomError gas: {gas_err}")
    assert gas_err < gas_str
