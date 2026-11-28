import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("Reentrancy Protection", function () {
  const ONE_DAY = 86400;
  const SEVEN_DAYS = 7 * ONE_DAY;
  const parseEVL = (n: number) => ethers.parseUnits(String(n), 18);
  const PROOF_HASH = ethers.keccak256(ethers.toUtf8Bytes("ipfs://m0"));

  async function deployCampaignWithMaliciousToken(goal = parseEVL(1000)) {
    const [creator, contributor] = await ethers.getSigners();
    const Malicious = await ethers.getContractFactory("MaliciousToken");
    const malicious = await Malicious.deploy();

    const deadline = (await time.latest()) + 7 * ONE_DAY;
    const Campaign = await ethers.getContractFactory("Campaign");
    const campaign = await Campaign.deploy(
      await malicious.getAddress(),
      creator.address,
      "Reentrancy Target",
      "Adversarial reentrancy test",
      goal,
      deadline,
      ["M1", "M2"],
      [50, 50]
    );

    await malicious.mint(contributor.address, parseEVL(5000));
    await malicious.connect(contributor).approve(await campaign.getAddress(), parseEVL(5000));
    return { creator, contributor, malicious, campaign };
  }

  it("blocks reentrant claimRefund() on a Failed campaign", async function () {
    const { contributor, malicious, campaign } = await deployCampaignWithMaliciousToken(parseEVL(1000));
    await campaign.connect(contributor).pledge(parseEVL(400));
    await time.increase(8 * ONE_DAY);

    const payload = campaign.interface.encodeFunctionData("claimRefund");
    await malicious.setAttack(await campaign.getAddress(), payload, true, false);

    await expect(campaign.connect(contributor).claimRefund()).to.be.revertedWithCustomError(
      campaign,
      "ReentrancyGuardReentrantCall"
    );
    expect(await malicious.attacked()).to.equal(false);
    expect(await malicious.balanceOf(await campaign.getAddress())).to.equal(parseEVL(400));
  });

  it("blocks reentrant claimRefund() on a Cancelled campaign", async function () {
    const { creator, contributor, malicious, campaign } = await deployCampaignWithMaliciousToken(
      parseEVL(1000)
    );
    await campaign.connect(contributor).pledge(parseEVL(1000));
    await campaign.connect(creator).submitMilestone("ipfs://m0", PROOF_HASH);
    await campaign.connect(contributor).vote(false);
    await time.increase(SEVEN_DAYS + 1);
    await campaign.finalizeMilestone();

    const payload = campaign.interface.encodeFunctionData("claimRefund");
    await malicious.setAttack(await campaign.getAddress(), payload, true, false);

    await expect(campaign.connect(contributor).claimRefund()).to.be.revertedWithCustomError(
      campaign,
      "ReentrancyGuardReentrantCall"
    );
    expect(await malicious.attacked()).to.equal(false);
    expect(await malicious.balanceOf(await campaign.getAddress())).to.equal(parseEVL(1000));
  });

  it("blocks reentrant withdrawMilestone() during token transfer", async function () {
    const { creator, contributor, malicious, campaign } = await deployCampaignWithMaliciousToken(
      parseEVL(1000)
    );
    await campaign.connect(contributor).pledge(parseEVL(1000));
    await campaign.connect(creator).submitMilestone("ipfs://m0", PROOF_HASH);
    await campaign.connect(contributor).vote(true);
    await time.increase(SEVEN_DAYS + 1);
    await campaign.finalizeMilestone();

    const payload = campaign.interface.encodeFunctionData("withdrawMilestone");
    await malicious.setAttack(await campaign.getAddress(), payload, true, false);

    await expect(campaign.connect(creator).withdrawMilestone()).to.be.revertedWithCustomError(
      campaign,
      "ReentrancyGuardReentrantCall"
    );
    expect(await malicious.attacked()).to.equal(false);
    expect(await malicious.balanceOf(await campaign.getAddress())).to.equal(parseEVL(1000));
  });

  it("blocks reentrant pledge() during transferFrom", async function () {
    const { contributor, malicious, campaign } = await deployCampaignWithMaliciousToken(parseEVL(1000));
    const payload = campaign.interface.encodeFunctionData("pledge", [parseEVL(100)]);
    await malicious.setAttack(await campaign.getAddress(), payload, false, true);

    await expect(campaign.connect(contributor).pledge(parseEVL(100))).to.be.revertedWithCustomError(
      campaign,
      "ReentrancyGuardReentrantCall"
    );
    expect(await malicious.attacked()).to.equal(false);
    expect(await malicious.balanceOf(await campaign.getAddress())).to.equal(0);
  });
});
