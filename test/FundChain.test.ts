import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import type { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import type { Campaign, CampaignFactory, MockStablecoin } from "../typechain-types";

describe("FundChain", function () {
  const ONE_DAY = 86400;
  const SEVEN_DAYS = 7 * ONE_DAY;
  const parseFUSD = (n: string | number) => ethers.parseUnits(String(n), 18);

  let token: MockStablecoin;
  let factory: CampaignFactory;
  let creator: SignerWithAddress;
  let alice: SignerWithAddress;
  let bob: SignerWithAddress;
  let carol: SignerWithAddress;
  let outsider: SignerWithAddress;

  async function deployFixture() {
    [creator, alice, bob, carol, outsider] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockStablecoin");
    token = await Token.deploy();

    const Factory = await ethers.getContractFactory("CampaignFactory");
    factory = await Factory.deploy(await token.getAddress());

    for (const user of [alice, bob, carol]) {
      await token.mint(user.address, parseFUSD(100_000));
    }
  }

  async function createDefaultCampaign(
    goal = parseFUSD(1000),
    duration = 14 * ONE_DAY,
    descriptions = ["Prototype", "Beta", "Launch"],
    percentages = [20, 30, 50]
  ): Promise<Campaign> {
    const deadline = (await time.latest()) + duration;
    const tx = await factory
      .connect(creator)
      .createCampaign("Solar Microgrid", goal, deadline, descriptions, percentages);
    const receipt = await tx.wait();
    const event = receipt!.logs
      .map((log) => {
        try {
          return factory.interface.parseLog(log);
        } catch {
          return null;
        }
      })
      .find((e) => e?.name === "CampaignCreated");

    const campaignAddr = event!.args.campaign as string;
    return ethers.getContractAt("Campaign", campaignAddr);
  }

  async function pledgeAs(campaign: Campaign, user: SignerWithAddress, amount: bigint) {
    const addr = await campaign.getAddress();
    await token.connect(user).approve(addr, amount);
    await campaign.connect(user).pledge(amount);
  }

  beforeEach(async function () {
    await deployFixture();
  });

  describe("MockStablecoin", function () {
    it("has expected metadata and supports mint and faucet", async function () {
      expect(await token.name()).to.equal("FundChain USD");
      expect(await token.symbol()).to.equal("FUSD");
      expect(await token.decimals()).to.equal(18);

      await token.connect(outsider).faucet();
      expect(await token.balanceOf(outsider.address)).to.equal(parseFUSD(10_000));

      await token.mint(outsider.address, parseFUSD(500));
      expect(await token.balanceOf(outsider.address)).to.equal(parseFUSD(10_500));
    });
  });

  describe("CampaignFactory & Input Validation", function () {
    it("rejects zero token address in constructor", async function () {
      const Factory = await ethers.getContractFactory("CampaignFactory");
      await expect(Factory.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
        Factory,
        "InvalidToken"
      );
    });

    it("registers campaigns, emits CampaignCreated, and isolates multiple campaigns", async function () {
      const c1 = await createDefaultCampaign(parseFUSD(1000));
      const deadline2 = (await time.latest()) + 10 * ONE_DAY;
      await expect(
        factory
          .connect(alice)
          .createCampaign("Clean Water", parseFUSD(2000), deadline2, ["Phase 1", "Phase 2"], [40, 60])
      ).to.emit(factory, "CampaignCreated");

      expect(await factory.getCampaignCount()).to.equal(2);
      const list = await factory.getCampaigns();
      expect(list.length).to.equal(2);
      expect(list[0]).to.equal(await c1.getAddress());

      const c2 = await ethers.getContractAt("Campaign", list[1]);
      expect(await c1.creator()).to.equal(creator.address);
      expect(await c2.creator()).to.equal(alice.address);
      expect(await c1.goal()).to.equal(parseFUSD(1000));
      expect(await c2.goal()).to.equal(parseFUSD(2000));
    });

    it("validates goal, deadline, title, milestone count, lengths, and percentages", async function () {
      const future = (await time.latest()) + ONE_DAY;
      const Campaign = await ethers.getContractFactory("Campaign");

      await expect(
        factory.createCampaign("Test", 0, future, ["A", "B"], [50, 50])
      ).to.be.revertedWithCustomError(Campaign, "InvalidGoal");

      await expect(
        factory.createCampaign("Test", parseFUSD(100), await time.latest(), ["A", "B"], [50, 50])
      ).to.be.revertedWithCustomError(Campaign, "InvalidDeadline");

      await expect(
        factory.createCampaign("", parseFUSD(100), future, ["A", "B"], [50, 50])
      ).to.be.revertedWithCustomError(Campaign, "EmptyTitle");

      await expect(
        factory.createCampaign("Test", parseFUSD(100), future, ["A"], [100])
      ).to.be.revertedWithCustomError(Campaign, "InvalidMilestoneCount");

      await expect(
        factory.createCampaign(
          "Test",
          parseFUSD(100),
          future,
          ["1", "2", "3", "4", "5", "6"],
          [10, 20, 20, 20, 15, 15]
        )
      ).to.be.revertedWithCustomError(Campaign, "InvalidMilestoneCount");

      await expect(
        factory.createCampaign("Test", parseFUSD(100), future, ["A", "B"], [50])
      ).to.be.revertedWithCustomError(Campaign, "LengthMismatch");

      await expect(
        factory.createCampaign("Test", parseFUSD(100), future, ["A", "B"], [0, 100])
      ).to.be.revertedWithCustomError(Campaign, "InvalidPercentage");

      await expect(
        factory.createCampaign("Test", parseFUSD(100), future, ["A", "B"], [40, 50])
      ).to.be.revertedWithCustomError(Campaign, "InvalidPercentageSum");
    });
  });

  describe("Pledging & Failed Campaign Refunds", function () {
    it("accepts pledges, updates summary, and rejects zero or post-deadline pledges", async function () {
      const campaign = await createDefaultCampaign();

      await expect(campaign.connect(alice).pledge(0)).to.be.revertedWithCustomError(
        campaign,
        "ZeroAmount"
      );

      await pledgeAs(campaign, alice, parseFUSD(400));
      await pledgeAs(campaign, bob, parseFUSD(600));

      expect(await campaign.pledges(alice.address)).to.equal(parseFUSD(400));
      expect(await campaign.totalPledged()).to.equal(parseFUSD(1000));
      expect(await campaign.currentState()).to.equal(0); // Funding

      const summary = await campaign.getSummary();
      expect(summary.title).to.equal("Solar Microgrid");
      expect(summary.totalPledged).to.equal(parseFUSD(1000));
      expect(summary.milestoneCount).to.equal(3);

      await time.increase(15 * ONE_DAY);
      expect(await campaign.currentState()).to.equal(2); // Active

      await token.connect(carol).approve(await campaign.getAddress(), parseFUSD(100));
      await expect(campaign.connect(carol).pledge(parseFUSD(100))).to.be.revertedWithCustomError(
        campaign,
        "PledgingClosedError"
      );
    });

    it("transitions to Failed when deadline passes below goal and gives full pull refunds", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(300));
      await pledgeAs(campaign, bob, parseFUSD(200));

      await expect(campaign.connect(alice).claimRefund()).to.be.revertedWithCustomError(
        campaign,
        "RefundNotAvailable"
      );

      await time.increase(15 * ONE_DAY);
      expect(await campaign.currentState()).to.equal(1); // Failed

      await expect(campaign.connect(creator).submitMilestone("ipfs://proof")).to.be.revertedWithCustomError(
        campaign,
        "CampaignNotActive"
      );

      const aliceBefore = await token.balanceOf(alice.address);
      await expect(campaign.connect(alice).claimRefund())
        .to.emit(campaign, "RefundClaimed")
        .withArgs(alice.address, parseFUSD(300));
      expect(await token.balanceOf(alice.address)).to.equal(aliceBefore + parseFUSD(300));
      expect(await campaign.refundClaimed(alice.address)).to.equal(true);

      await expect(campaign.connect(alice).claimRefund()).to.be.revertedWithCustomError(
        campaign,
        "RefundAlreadyClaimed"
      );

      await expect(campaign.connect(outsider).claimRefund()).to.be.revertedWithCustomError(
        campaign,
        "NothingToRefund"
      );
    });

    it("freezes voting weight once creator submits first milestone even before deadline", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(1000));

      await campaign.connect(creator).submitMilestone("ipfs://m0");
      expect(await campaign.currentState()).to.equal(2); // Active

      await token.connect(bob).approve(await campaign.getAddress(), parseFUSD(500));
      await expect(campaign.connect(bob).pledge(parseFUSD(500))).to.be.revertedWithCustomError(
        campaign,
        "PledgingClosedError"
      );
    });
  });

  describe("Milestone Submission, Voting, Extension & Finalization", function () {
    it("enforces creator-only submission, non-empty proof, and funding-ended checks", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(500));

      await expect(campaign.connect(alice).submitMilestone("ipfs://m0")).to.be.revertedWithCustomError(
        campaign,
        "NotCreator"
      );
      await expect(campaign.connect(creator).submitMilestone("")).to.be.revertedWithCustomError(
        campaign,
        "EmptyProof"
      );
      await expect(campaign.connect(creator).submitMilestone("ipfs://m0")).to.be.revertedWithCustomError(
        campaign,
        "FundingNotEnded"
      );
    });

    it("enforces contributor-only, one-vote-per-milestone, weighted voting, and window bounds", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(600));
      await pledgeAs(campaign, bob, parseFUSD(400));

      await expect(campaign.connect(alice).vote(true)).to.be.revertedWithCustomError(
        campaign,
        "VotingNotOpen"
      );

      await campaign.connect(creator).submitMilestone("ipfs://m0");

      await expect(campaign.connect(outsider).vote(true)).to.be.revertedWithCustomError(
        campaign,
        "NotAContributor"
      );

      await expect(campaign.connect(alice).vote(true))
        .to.emit(campaign, "Voted")
        .withArgs(0, alice.address, true, parseFUSD(600));
      expect(await campaign.hasVoted(0, alice.address)).to.equal(true);

      await expect(campaign.connect(alice).vote(false)).to.be.revertedWithCustomError(
        campaign,
        "AlreadyVoted"
      );

      await campaign.connect(bob).vote(false);

      await expect(campaign.finalizeMilestone()).to.be.revertedWithCustomError(
        campaign,
        "VotingStillOpen"
      );

      await time.increase(SEVEN_DAYS + 1);
      await expect(campaign.connect(carol).vote(true)).to.be.revertedWithCustomError(
        campaign,
        "VotingClosed"
      );

      await expect(campaign.finalizeMilestone())
        .to.emit(campaign, "MilestoneApproved")
        .withArgs(0, parseFUSD(600), parseFUSD(400));
    });

    it("extends voting once when quorum is missed, then passes if quorum is met", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(400));
      await pledgeAs(campaign, bob, parseFUSD(400));
      await pledgeAs(campaign, carol, parseFUSD(200));

      await campaign.connect(creator).submitMilestone("ipfs://m0");
      await campaign.connect(alice).vote(true); // 400 / 1000 = 40% < 50% quorum

      await time.increase(SEVEN_DAYS + 1);
      await expect(campaign.finalizeMilestone()).to.emit(campaign, "VotingExtended");

      // Bob votes during extension -> 800 / 1000 = 80% quorum
      await campaign.connect(bob).vote(true);
      await time.increase(SEVEN_DAYS + 1);

      await expect(campaign.finalizeMilestone())
        .to.emit(campaign, "MilestoneApproved")
        .withArgs(0, parseFUSD(800), 0);
    });

    it("cancels campaign if quorum is still missed after the single extension", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(300));
      await pledgeAs(campaign, bob, parseFUSD(700));

      await campaign.connect(creator).submitMilestone("ipfs://m0");
      await campaign.connect(alice).vote(true); // 30% < 50%

      await time.increase(SEVEN_DAYS + 1);
      await campaign.finalizeMilestone(); // extended once

      await time.increase(SEVEN_DAYS + 1);
      await expect(campaign.finalizeMilestone())
        .to.emit(campaign, "MilestoneFailed")
        .and.to.emit(campaign, "CampaignCancelled")
        .withArgs(parseFUSD(1000));

      expect(await campaign.currentState()).to.equal(4); // Cancelled
    });

    it("cancels campaign on a tied vote (majority requires strictly > 50%)", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(500));
      await pledgeAs(campaign, bob, parseFUSD(500));

      await campaign.connect(creator).submitMilestone("ipfs://m0");
      await campaign.connect(alice).vote(true);
      await campaign.connect(bob).vote(false);

      await time.increase(SEVEN_DAYS + 1);
      await expect(campaign.finalizeMilestone()).to.emit(campaign, "MilestoneFailed");
      expect(await campaign.currentState()).to.equal(4); // Cancelled
    });
  });

  describe("Withdrawals, Full Completion & Proportional Cancellation Refunds", function () {
    it("completes all milestones, absorbs rounding dust in the final payout, and blocks extra submissions", async function () {
      const oddGoal = 1001n;
      const campaign = await createDefaultCampaign(oddGoal, 14 * ONE_DAY, ["M1", "M2", "M3"], [33, 33, 34]);
      await pledgeAs(campaign, alice, oddGoal);

      const expected = [330n, 330n, 341n]; // 330 + 330 + 341 = 1001 (dust = 1)

      for (let i = 0; i < 3; i++) {
        await campaign.connect(creator).submitMilestone(`ipfs://m${i}`);
        await campaign.connect(alice).vote(true);
        await time.increase(SEVEN_DAYS + 1);
        await campaign.finalizeMilestone();

        const before = await token.balanceOf(creator.address);
        await expect(campaign.connect(creator).withdrawMilestone())
          .to.emit(campaign, "MilestoneWithdrawn")
          .withArgs(i, expected[i]);
        expect(await token.balanceOf(creator.address)).to.equal(before + expected[i]);
      }

      expect(await campaign.currentState()).to.equal(3); // Completed
      expect(await campaign.released()).to.equal(oddGoal);
      expect(await token.balanceOf(await campaign.getAddress())).to.equal(0);

      await expect(campaign.connect(creator).submitMilestone("ipfs://extra")).to.be.revertedWithCustomError(
        campaign,
        "AllMilestonesSubmitted"
      );
    });

    it("enforces withdrawal guards (creator only, approved only, sequential milestones)", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000));
      await pledgeAs(campaign, alice, parseFUSD(1000));

      await campaign.connect(creator).submitMilestone("ipfs://m0");
      await expect(campaign.connect(creator).withdrawMilestone()).to.be.revertedWithCustomError(
        campaign,
        "MilestoneNotApproved"
      );

      await campaign.connect(alice).vote(true);
      await time.increase(SEVEN_DAYS + 1);
      await campaign.finalizeMilestone();

      await expect(campaign.connect(alice).withdrawMilestone()).to.be.revertedWithCustomError(
        campaign,
        "NotCreator"
      );
      await expect(campaign.connect(creator).submitMilestone("ipfs://m1")).to.be.revertedWithCustomError(
        campaign,
        "PreviousMilestoneNotWithdrawn"
      );
    });

    it("refunds unreleased funds proportionally after partial milestone payout and cancellation", async function () {
      const campaign = await createDefaultCampaign(parseFUSD(1000), 14 * ONE_DAY, ["M1", "M2", "M3"], [20, 30, 50]);
      await pledgeAs(campaign, alice, parseFUSD(700));
      await pledgeAs(campaign, bob, parseFUSD(300));

      // Milestone 0 (20%) approved and withdrawn -> 200 FUSD released, 800 FUSD remains.
      await campaign.connect(creator).submitMilestone("ipfs://m0");
      await campaign.connect(alice).vote(true);
      await time.increase(SEVEN_DAYS + 1);
      await campaign.finalizeMilestone();
      await campaign.connect(creator).withdrawMilestone();

      // Milestone 1 rejected by majority -> Cancelled with 800 FUSD unreleased.
      await campaign.connect(creator).submitMilestone("ipfs://m1");
      await campaign.connect(alice).vote(false);
      await campaign.connect(bob).vote(true);
      await time.increase(SEVEN_DAYS + 1);
      await campaign.finalizeMilestone();

      expect(await campaign.currentState()).to.equal(4); // Cancelled
      expect(await campaign.unreleasedAtCancel()).to.equal(parseFUSD(800));

      const aliceBefore = await token.balanceOf(alice.address);
      const bobBefore = await token.balanceOf(bob.address);

      await expect(campaign.connect(alice).claimRefund())
        .to.emit(campaign, "RefundClaimed")
        .withArgs(alice.address, parseFUSD(560)); // 700 * 800 / 1000
      await expect(campaign.connect(bob).claimRefund())
        .to.emit(campaign, "RefundClaimed")
        .withArgs(bob.address, parseFUSD(240)); // 300 * 800 / 1000

      expect(await token.balanceOf(alice.address)).to.equal(aliceBefore + parseFUSD(560));
      expect(await token.balanceOf(bob.address)).to.equal(bobBefore + parseFUSD(240));
      expect(await token.balanceOf(await campaign.getAddress())).to.equal(0);
    });
  });
});
