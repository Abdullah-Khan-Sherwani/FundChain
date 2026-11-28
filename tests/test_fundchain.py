"""Core FundChain smart contract tests (MockStablecoin, Factory, Campaign lifecycle)."""

from web3.logs import DISCARD

from conftest import (
    DEFAULT_DESC,
    ONE_DAY,
    PROOF_HASH,
    SEVEN_DAYS,
    ZERO_ADDRESS,
    assert_reverts_with_error,
    create_default_campaign,
    deploy,
    get_contract,
    latest_timestamp,
    load_artifact,
    parse_fusd,
    pledge_as,
    time_travel,
)


# ---------------------------------------------------------------------------
# MockStablecoin (2 tests)
# ---------------------------------------------------------------------------


def test_mock_stablecoin_metadata_and_faucet(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    assert token.functions.name().call() == "FundChain USD"
    assert token.functions.symbol().call() == "FUSD"
    assert token.functions.decimals().call() == 18

    w3.eth.wait_for_transaction_receipt(
        token.functions.faucet().transact({"from": accounts["outsider"]})
    )
    assert token.functions.balanceOf(accounts["outsider"]).call() == parse_fusd(10_000)


def test_mock_stablecoin_mint(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    w3.eth.wait_for_transaction_receipt(
        token.functions.mint(accounts["outsider"], parse_fusd(500)).transact(
            {"from": accounts["creator"]}
        )
    )
    assert token.functions.balanceOf(accounts["outsider"]).call() == parse_fusd(500)


# ---------------------------------------------------------------------------
# CampaignFactory & Input Validation (4 tests)
# ---------------------------------------------------------------------------


def test_factory_rejects_zero_token_address(w3, accounts):
    factory_abi = load_artifact("CampaignFactory.sol/CampaignFactory.json")["abi"]
    assert_reverts_with_error(
        factory_abi,
        "InvalidToken",
        lambda: deploy(
            w3, "CampaignFactory.sol/CampaignFactory.json", ZERO_ADDRESS, sender=accounts["creator"]
        ),
    )


def test_factory_registers_and_isolates_campaigns(env):
    w3, accounts, factory = env["w3"], env["accounts"], env["factory"]
    c1 = create_default_campaign(env, goal=parse_fusd(1000))

    deadline2 = latest_timestamp(w3) + 10 * ONE_DAY
    tx = factory.functions.createCampaign(
        "Clean Water",
        "Borehole well",
        parse_fusd(2000),
        deadline2,
        ["Phase 1", "Phase 2"],
        [40, 60],
    ).transact({"from": accounts["alice"]})
    receipt = w3.eth.wait_for_transaction_receipt(tx)
    events = factory.events.CampaignCreated().process_receipt(receipt)
    assert len(events) == 1

    assert factory.functions.getCampaignCount().call() == 2
    campaigns = factory.functions.getCampaigns().call()
    assert len(campaigns) == 2
    assert campaigns[0] == c1.address

    c2 = get_contract(w3, "Campaign.sol/Campaign.json", campaigns[1])
    assert c1.functions.creator().call() == accounts["creator"]
    assert c2.functions.creator().call() == accounts["alice"]
    assert c1.functions.description().call() == DEFAULT_DESC
    assert c2.functions.description().call() == "Borehole well"
    assert c1.functions.goal().call() == parse_fusd(1000)
    assert c2.functions.goal().call() == parse_fusd(2000)


def test_factory_validates_goal_deadline_and_title(env):
    w3, accounts, factory = env["w3"], env["accounts"], env["factory"]
    campaign_abi = load_artifact("Campaign.sol/Campaign.json")["abi"]
    future = latest_timestamp(w3) + ONE_DAY

    assert_reverts_with_error(
        campaign_abi,
        "InvalidGoal",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, 0, future, ["A", "B"], [50, 50]
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "InvalidDeadline",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, parse_fusd(100), latest_timestamp(w3), ["A", "B"], [50, 50]
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "EmptyTitle",
        lambda: factory.functions.createCampaign(
            "", DEFAULT_DESC, parse_fusd(100), future, ["A", "B"], [50, 50]
        ).transact({"from": accounts["creator"]}),
    )


def test_factory_validates_milestones_and_percentages(env):
    w3, accounts, factory = env["w3"], env["accounts"], env["factory"]
    campaign_abi = load_artifact("Campaign.sol/Campaign.json")["abi"]
    future = latest_timestamp(w3) + ONE_DAY

    assert_reverts_with_error(
        campaign_abi,
        "InvalidMilestoneCount",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, parse_fusd(100), future, ["A"], [100]
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "InvalidMilestoneCount",
        lambda: factory.functions.createCampaign(
            "Test",
            DEFAULT_DESC,
            parse_fusd(100),
            future,
            ["1", "2", "3", "4", "5", "6"],
            [10, 20, 20, 20, 15, 15],
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "LengthMismatch",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, parse_fusd(100), future, ["A", "B"], [50]
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "InvalidPercentage",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, parse_fusd(100), future, ["A", "B"], [0, 100]
        ).transact({"from": accounts["creator"]}),
    )
    assert_reverts_with_error(
        campaign_abi,
        "InvalidPercentageSum",
        lambda: factory.functions.createCampaign(
            "Test", DEFAULT_DESC, parse_fusd(100), future, ["A", "B"], [40, 50]
        ).transact({"from": accounts["creator"]}),
    )


# ---------------------------------------------------------------------------
# Pledging & Failed Campaign Refunds (3 tests)
# ---------------------------------------------------------------------------


def test_pledging_contributor_count_and_deadline_cutoff(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    campaign = create_default_campaign(env)

    assert_reverts_with_error(
        campaign,
        "ZeroAmount",
        lambda: campaign.functions.pledge(0).transact({"from": accounts["alice"]}),
    )

    pledge_as(env, campaign, accounts["alice"], parse_fusd(250))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(150))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(600))

    assert campaign.functions.pledges(accounts["alice"]).call() == parse_fusd(400)
    assert campaign.functions.contributorCount().call() == 2
    assert campaign.functions.totalPledged().call() == parse_fusd(1000)
    assert campaign.functions.currentState().call() == 0  # Funding

    summary = campaign.functions.getSummary().call()
    # (title, description, creator, token, goal, deadline, totalPledged, contributorCount, state, milestoneCount, currentMilestone)
    assert summary[0] == "Solar Microgrid"
    assert summary[1] == DEFAULT_DESC
    assert summary[6] == parse_fusd(1000)
    assert summary[7] == 2
    assert summary[9] == 3

    time_travel(w3, 15 * ONE_DAY)
    assert campaign.functions.currentState().call() == 2  # Active

    w3.eth.wait_for_transaction_receipt(
        token.functions.approve(campaign.address, parse_fusd(100)).transact(
            {"from": accounts["carol"]}
        )
    )
    assert_reverts_with_error(
        campaign,
        "PledgingClosedError",
        lambda: campaign.functions.pledge(parse_fusd(100)).transact({"from": accounts["carol"]}),
    )


def test_failed_campaign_full_refund_and_double_claim_block(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(300))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(200))

    assert_reverts_with_error(
        campaign,
        "RefundNotAvailable",
        lambda: campaign.functions.claimRefund().transact({"from": accounts["alice"]}),
    )

    time_travel(w3, 15 * ONE_DAY)
    assert campaign.functions.currentState().call() == 1  # Failed

    assert_reverts_with_error(
        campaign,
        "CampaignNotActive",
        lambda: campaign.functions.submitMilestone("ipfs://proof", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )

    alice_before = token.functions.balanceOf(accounts["alice"]).call()
    tx = campaign.functions.claimRefund().transact({"from": accounts["alice"]})
    receipt = w3.eth.wait_for_transaction_receipt(tx)
    events = campaign.events.RefundClaimed().process_receipt(receipt, errors=DISCARD)
    assert events[0]["args"]["contributor"] == accounts["alice"]
    assert events[0]["args"]["amount"] == parse_fusd(300)

    assert token.functions.balanceOf(accounts["alice"]).call() == alice_before + parse_fusd(300)
    assert campaign.functions.refundClaimed(accounts["alice"]).call() is True

    assert_reverts_with_error(
        campaign,
        "RefundAlreadyClaimed",
        lambda: campaign.functions.claimRefund().transact({"from": accounts["alice"]}),
    )
    assert_reverts_with_error(
        campaign,
        "NothingToRefund",
        lambda: campaign.functions.claimRefund().transact({"from": accounts["outsider"]}),
    )


def test_voting_weight_freezes_on_first_milestone_submission(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(1000))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    assert campaign.functions.currentState().call() == 2  # Active

    w3.eth.wait_for_transaction_receipt(
        token.functions.approve(campaign.address, parse_fusd(500)).transact(
            {"from": accounts["bob"]}
        )
    )
    assert_reverts_with_error(
        campaign,
        "PledgingClosedError",
        lambda: campaign.functions.pledge(parse_fusd(500)).transact({"from": accounts["bob"]}),
    )


# ---------------------------------------------------------------------------
# Milestone Submission, Voting, Extension & Finalization (6 tests)
# ---------------------------------------------------------------------------


def test_milestone_submission_guards(env):
    accounts = env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(500))

    assert_reverts_with_error(
        campaign,
        "NotCreator",
        lambda: campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["alice"]}
        ),
    )
    assert_reverts_with_error(
        campaign,
        "EmptyProof",
        lambda: campaign.functions.submitMilestone("", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )
    assert_reverts_with_error(
        campaign,
        "FundingNotEnded",
        lambda: campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )


def test_milestone_stores_proof_and_blocks_overlapping_submission(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(1000))

    tx = campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
        {"from": accounts["creator"]}
    )
    receipt = w3.eth.wait_for_transaction_receipt(tx)
    assert len(campaign.events.MilestoneSubmitted().process_receipt(receipt)) == 1

    milestones = campaign.functions.getMilestones().call()
    # Milestone tuple: (description, percentage, proof, proofHash, votingStart, votingEnd, votesFor, votesAgainst, finalized, approved, withdrawn, extended)
    assert milestones[0][2] == "ipfs://m0"
    assert milestones[0][3] == PROOF_HASH

    assert_reverts_with_error(
        campaign,
        "VotingNotOpen",
        lambda: campaign.functions.submitMilestone("ipfs://m0-dup", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )


def test_weighted_voting_and_window_bounds(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(600))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(400))

    assert_reverts_with_error(
        campaign,
        "VotingNotOpen",
        lambda: campaign.functions.vote(True).transact({"from": accounts["alice"]}),
    )

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )

    assert_reverts_with_error(
        campaign,
        "NotAContributor",
        lambda: campaign.functions.vote(True).transact({"from": accounts["outsider"]}),
    )

    tx = campaign.functions.vote(True).transact({"from": accounts["alice"]})
    receipt = w3.eth.wait_for_transaction_receipt(tx)
    vote_ev = campaign.events.Voted().process_receipt(receipt, errors=DISCARD)[0]["args"]
    assert vote_ev["milestoneIdx"] == 0
    assert vote_ev["voter"] == accounts["alice"]
    assert vote_ev["approve"] is True
    assert vote_ev["weight"] == parse_fusd(600)
    assert campaign.functions.hasVoted(0, accounts["alice"]).call() is True

    assert_reverts_with_error(
        campaign,
        "AlreadyVoted",
        lambda: campaign.functions.vote(False).transact({"from": accounts["alice"]}),
    )

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(False).transact({"from": accounts["bob"]})
    )

    assert_reverts_with_error(
        campaign,
        "VotingStillOpen",
        lambda: campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]}),
    )

    time_travel(w3, SEVEN_DAYS + 1)
    assert_reverts_with_error(
        campaign,
        "VotingClosed",
        lambda: campaign.functions.vote(True).transact({"from": accounts["carol"]}),
    )

    fin_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )
    fin_ev = campaign.events.MilestoneFinalized().process_receipt(fin_receipt, errors=DISCARD)[0]["args"]
    assert fin_ev["milestoneIdx"] == 0
    assert fin_ev["approved"] is True


def test_extend_voting_once_then_pass_on_quorum(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(400))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(400))
    pledge_as(env, campaign, accounts["carol"], parse_fusd(200))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )

    assert_reverts_with_error(
        campaign,
        "VotingStillOpen",
        lambda: campaign.functions.extendVoting().transact({"from": accounts["creator"]}),
    )

    time_travel(w3, SEVEN_DAYS + 1)
    assert_reverts_with_error(
        campaign,
        "QuorumNotReachedCanExtend",
        lambda: campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]}),
    )

    ext_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.extendVoting().transact({"from": accounts["creator"]})
    )
    assert len(campaign.events.VotingExtended().process_receipt(ext_receipt)) == 1
    assert campaign.functions.getMilestones().call()[0][7] is True  # extended

    # Bob votes during extension -> 800 / 1000 = 80% quorum
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["bob"]})
    )
    time_travel(w3, SEVEN_DAYS + 1)

    fin_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )
    fin_ev = campaign.events.MilestoneFinalized().process_receipt(fin_receipt, errors=DISCARD)[0]["args"]
    assert fin_ev["milestoneIdx"] == 0
    assert fin_ev["approved"] is True


def test_extend_voting_rejects_when_quorum_already_reached(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(600))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(400))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )
    time_travel(w3, SEVEN_DAYS + 1)

    assert_reverts_with_error(
        campaign,
        "QuorumAlreadyReached",
        lambda: campaign.functions.extendVoting().transact({"from": accounts["creator"]}),
    )


def test_cancels_after_single_extension_if_quorum_still_missed(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(300))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(700))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )

    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.extendVoting().transact({"from": accounts["creator"]})
    )

    time_travel(w3, SEVEN_DAYS + 1)
    assert_reverts_with_error(
        campaign,
        "VotingAlreadyExtended",
        lambda: campaign.functions.extendVoting().transact({"from": accounts["creator"]}),
    )

    fin_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )
    fin_ev = campaign.events.MilestoneFinalized().process_receipt(fin_receipt, errors=DISCARD)[0]["args"]
    cancel_ev = campaign.events.CampaignCancelled().process_receipt(fin_receipt, errors=DISCARD)[0]["args"]
    assert fin_ev["milestoneIdx"] == 0
    assert fin_ev["approved"] is False
    assert cancel_ev["unreleased"] == parse_fusd(1000)
    assert campaign.functions.currentState().call() == 4  # Cancelled


def test_cancels_on_tied_vote(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(500))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(500))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(False).transact({"from": accounts["bob"]})
    )

    time_travel(w3, SEVEN_DAYS + 1)
    fin_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )
    fin_ev = campaign.events.MilestoneFinalized().process_receipt(fin_receipt)[0]["args"]
    assert fin_ev["approved"] is False
    assert campaign.functions.currentState().call() == 4  # Cancelled


# ---------------------------------------------------------------------------
# Withdrawals, Full Completion & Proportional Cancellation Refunds (3 tests)
# ---------------------------------------------------------------------------


def test_full_completion_absorbs_rounding_dust(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    odd_goal = 1001
    campaign = create_default_campaign(
        env, goal=odd_goal, descriptions=["M1", "M2", "M3"], percentages=[33, 33, 34]
    )
    pledge_as(env, campaign, accounts["alice"], odd_goal)

    expected = [330, 330, 341]  # 330 + 330 + 341 = 1001 (dust = 1)
    for i in range(3):
        w3.eth.wait_for_transaction_receipt(
            campaign.functions.submitMilestone(f"ipfs://m{i}", PROOF_HASH).transact(
                {"from": accounts["creator"]}
            )
        )
        w3.eth.wait_for_transaction_receipt(
            campaign.functions.vote(True).transact({"from": accounts["alice"]})
        )
        time_travel(w3, SEVEN_DAYS + 1)
        w3.eth.wait_for_transaction_receipt(
            campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
        )

        before = token.functions.balanceOf(accounts["creator"]).call()
        w_receipt = w3.eth.wait_for_transaction_receipt(
            campaign.functions.withdrawMilestone().transact({"from": accounts["creator"]})
        )
        w_ev = campaign.events.MilestoneWithdrawn().process_receipt(w_receipt, errors=DISCARD)[0]["args"]
        assert w_ev["milestoneIdx"] == i
        assert w_ev["amount"] == expected[i]
        assert token.functions.balanceOf(accounts["creator"]).call() == before + expected[i]

    assert campaign.functions.currentState().call() == 3  # Completed
    assert campaign.functions.released().call() == odd_goal
    assert token.functions.balanceOf(campaign.address).call() == 0

    assert_reverts_with_error(
        campaign,
        "AllMilestonesSubmitted",
        lambda: campaign.functions.submitMilestone("ipfs://extra", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )


def test_withdrawal_guards(env):
    w3, accounts = env["w3"], env["accounts"]
    campaign = create_default_campaign(env, goal=parse_fusd(1000))
    pledge_as(env, campaign, accounts["alice"], parse_fusd(1000))

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    assert_reverts_with_error(
        campaign,
        "MilestoneNotApproved",
        lambda: campaign.functions.withdrawMilestone().transact({"from": accounts["creator"]}),
    )

    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )

    assert_reverts_with_error(
        campaign,
        "NotCreator",
        lambda: campaign.functions.withdrawMilestone().transact({"from": accounts["alice"]}),
    )
    assert_reverts_with_error(
        campaign,
        "PreviousMilestoneNotWithdrawn",
        lambda: campaign.functions.submitMilestone("ipfs://m1", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        ),
    )


def test_proportional_cancellation_refunds_after_partial_payout(env):
    w3, accounts, token = env["w3"], env["accounts"], env["token"]
    campaign = create_default_campaign(
        env, goal=parse_fusd(1000), descriptions=["M1", "M2", "M3"], percentages=[20, 30, 50]
    )
    pledge_as(env, campaign, accounts["alice"], parse_fusd(700))
    pledge_as(env, campaign, accounts["bob"], parse_fusd(300))

    # Milestone 0 (20%) approved and withdrawn -> 200 FUSD released, 800 FUSD remains.
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m0", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["alice"]})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.withdrawMilestone().transact({"from": accounts["creator"]})
    )

    # Milestone 1 rejected by majority -> Cancelled with 800 FUSD unreleased.
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.submitMilestone("ipfs://m1", PROOF_HASH).transact(
            {"from": accounts["creator"]}
        )
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(False).transact({"from": accounts["alice"]})
    )
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.vote(True).transact({"from": accounts["bob"]})
    )
    time_travel(w3, SEVEN_DAYS + 1)
    w3.eth.wait_for_transaction_receipt(
        campaign.functions.finalizeMilestone().transact({"from": accounts["creator"]})
    )

    assert campaign.functions.currentState().call() == 4  # Cancelled
    assert campaign.functions.unreleasedAtCancel().call() == parse_fusd(800)

    alice_before = token.functions.balanceOf(accounts["alice"]).call()
    bob_before = token.functions.balanceOf(accounts["bob"]).call()

    a_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.claimRefund().transact({"from": accounts["alice"]})
    )
    a_ev = campaign.events.RefundClaimed().process_receipt(a_receipt, errors=DISCARD)[0]["args"]
    assert a_ev["amount"] == parse_fusd(560)  # 700 * 800 / 1000

    b_receipt = w3.eth.wait_for_transaction_receipt(
        campaign.functions.claimRefund().transact({"from": accounts["bob"]})
    )
    b_ev = campaign.events.RefundClaimed().process_receipt(b_receipt, errors=DISCARD)[0]["args"]
    assert b_ev["amount"] == parse_fusd(240)  # 300 * 800 / 1000

    assert token.functions.balanceOf(accounts["alice"]).call() == alice_before + parse_fusd(560)
    assert token.functions.balanceOf(accounts["bob"]).call() == bob_before + parse_fusd(240)
    assert token.functions.balanceOf(campaign.address).call() == 0
