"""Adversarial reentrancy tests using MaliciousToken."""

from conftest import (
    ONE_DAY,
    PROOF_HASH,
    SEVEN_DAYS,
    assert_reverts_with_error,
    deploy,
    latest_timestamp,
    parse_fusd,
    time_travel,
)


def _deploy_with_malicious_token(w3, accounts, goal=None):
    creator = accounts["creator"]
    contributor = accounts["alice"]
    goal = goal if goal is not None else parse_fusd(1000)

    malicious, _ = deploy(w3, "test/MaliciousToken.sol/MaliciousToken.json", sender=creator)
    deadline = latest_timestamp(w3) + 7 * ONE_DAY
    campaign, _ = deploy(
        w3,
        "Campaign.sol/Campaign.json",
        malicious.address,
        creator,
        "Reentrancy Target",
        "Adversarial reentrancy test",
        goal,
        deadline,
        ["M1", "M2"],
        [50, 50],
        sender=creator,
    )

    w3.eth.wait_for_transaction_receipt(
        malicious.functions.mint(contributor, parse_fusd(5000)).transact({"from": creator})
    )
    w3.eth.wait_for_transaction_receipt(
        malicious.functions.approve(campaign.address, parse_fusd(5000)).transact(
            {"from": contributor}
        )
    )
    return creator, contributor, malicious, campaign


def test_blocks_reentrant_claim_refund_on_failed_campaign(w3, accounts):
    creator, contributor, malicious, campaign = _deploy_with_malicious_token(w3, accounts)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.pledge(parse_fusd(400)).transact({"from": contributor})
    )
    time_travel(w3, 8 * ONE_DAY)

    payload = campaign.encode_abi("claimRefund")
    w3.eth.wait_for_transaction_receipt(
        malicious.functions.setAttack(campaign.address, payload, True, False).transact(
            {"from": creator}
        )
    )

    assert_reverts_with_error(
        campaign,
        "ReentrancyGuardReentrantCall",
        lambda: campaign.functions.claimRefund().transact({"from": contributor}),
    )
    assert malicious.functions.attacked().call() is False
    assert malicious.functions.balanceOf(campaign.address).call() == parse_fusd(400)


def test_blocks_reentrant_claim_refund_on_cancelled_campaign(w3, accounts):
    creator, contributor, malicious, campaign = _deploy_with_malicious_token(w3, accounts)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.pledge(parse_fusd(1000)).transact({"from": contributor})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact({"from": creator})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(False).transact({"from": contributor})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": creator})
    )

    payload = campaign.encode_abi("claimRefund")
    w3.eth.wait_for_transaction_receipt(
        malicious.functions.setAttack(campaign.address, payload, True, False).transact(
            {"from": creator}
        )
    )

    assert_reverts_with_error(
        campaign,
        "ReentrancyGuardReentrantCall",
        lambda: campaign.functions.claimRefund().transact({"from": contributor}),
    )
    assert malicious.functions.attacked().call() is False
    assert malicious.functions.balanceOf(campaign.address).call() == parse_fusd(1000)


def test_blocks_reentrant_withdraw_milestone(w3, accounts):
    creator, contributor, malicious, campaign = _deploy_with_malicious_token(w3, accounts)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.pledge(parse_fusd(1000)).transact({"from": contributor})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact({"from": creator})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": contributor})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": creator})
    )

    payload = campaign.encode_abi("withdrawMilestone")
    w3.eth.wait_for_transaction_receipt(
        malicious.functions.setAttack(campaign.address, payload, True, False).transact(
            {"from": creator}
        )
    )

    assert_reverts_with_error(
        campaign,
        "ReentrancyGuardReentrantCall",
        lambda: campaign.functions.withdrawMilestone().transact({"from": creator}),
    )
    assert malicious.functions.attacked().call() is False
    assert malicious.functions.balanceOf(campaign.address).call() == parse_fusd(1000)


def test_blocks_reentrant_pledge_during_transfer_from(w3, accounts):
    creator, contributor, malicious, campaign = _deploy_with_malicious_token(w3, accounts)
    payload = campaign.encode_abi("pledge", [parse_fusd(100)])
    w3.eth.wait_for_transaction_receipt(
        malicious.functions.setAttack(campaign.address, payload, False, True).transact(
            {"from": creator}
        )
    )

    assert_reverts_with_error(
        campaign,
        "ReentrancyGuardReentrantCall",
        lambda: campaign.functions.pledge(parse_fusd(100)).transact({"from": contributor}),
    )
    assert malicious.functions.attacked().call() is False
    assert malicious.functions.balanceOf(campaign.address).call() == 0
