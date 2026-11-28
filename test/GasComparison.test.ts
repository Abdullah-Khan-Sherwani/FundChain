import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("Gas Benchmarks & EIP-1167 Clone Comparison", function () {
  const ONE_DAY = 86400;
  const SEVEN_DAYS = 7 * ONE_DAY;
  const parseFUSD = (n: number) => ethers.parseUnits(String(n), 18);
  const PROOF_HASH = ethers.keccak256(ethers.toUtf8Bytes("ipfs://clone-m0"));

  it("validates CampaignCloneFactory constructor arguments", async function () {
    const CloneFactory = await ethers.getContractFactory("CampaignCloneFactory");
    await expect(
      CloneFactory.deploy(ethers.ZeroAddress, ethers.ZeroAddress)
    ).to.be.revertedWithCustomError(CloneFactory, "InvalidToken");

    const Token = await ethers.getContractFactory("MockStablecoin");
    const token = await Token.deploy();
    await expect(
      CloneFactory.deploy(await token.getAddress(), ethers.ZeroAddress)
    ).to.be.revertedWithCustomError(CloneFactory, "InvalidImplementation");
  });

  it("compares direct CampaignFactory vs EIP-1167 CampaignCloneFactory deployment gas", async function () {
    const [creator, alice] = await ethers.getSigners();
    const Token = await ethers.getContractFactory("MockStablecoin");
    const token = await Token.deploy();

    const DirectFactory = await ethers.getContractFactory("CampaignFactory");
    const directFactory = await DirectFactory.deploy(await token.getAddress());

    const Impl = await ethers.getContractFactory("CampaignCloneable");
    const impl = await Impl.deploy();

    // Implementation contract itself is locked against initialization.
    await expect(
      impl.initialize(
        await token.getAddress(),
        creator.address,
        "Locked",
        "Locked description",
        parseFUSD(100),
        (await time.latest()) + ONE_DAY,
        ["A", "B"],
        [50, 50]
      )
    ).to.be.revertedWithCustomError(impl, "AlreadyInitialized");

    const CloneFactory = await ethers.getContractFactory("CampaignCloneFactory");
    const cloneFactory = await CloneFactory.deploy(await token.getAddress(), await impl.getAddress());

    const deadline = (await time.latest()) + 14 * ONE_DAY;
    const directTx = await directFactory
      .connect(creator)
      .createCampaign("Direct Campaign", "Direct desc", parseFUSD(1000), deadline, ["M1", "M2"], [40, 60]);
    const directReceipt = await directTx.wait();

    const cloneTx = await cloneFactory
      .connect(creator)
      .createCampaign("Clone Campaign", "Clone desc", parseFUSD(1000), deadline, ["M1", "M2"], [40, 60]);
    const cloneReceipt = await cloneTx.wait();

    const directGas = directReceipt!.gasUsed;
    const cloneGas = cloneReceipt!.gasUsed;
    console.log(`    Direct CampaignFactory.createCampaign gas: ${directGas}`);
    console.log(`    Clone  CampaignCloneFactory.createCampaign gas: ${cloneGas}`);
    expect(cloneGas).to.be.lessThan(directGas / 3n);

    // Verify cloned campaign works end-to-end.
    const clones = await cloneFactory.getCampaigns();
    const cloneCampaign = await ethers.getContractAt("CampaignCloneable", clones[0]);
    await token.mint(alice.address, parseFUSD(1000));
    await token.connect(alice).approve(clones[0], parseFUSD(1000));
    await cloneCampaign.connect(alice).pledge(parseFUSD(1000));
    await cloneCampaign.connect(creator).submitMilestone("ipfs://clone-m0", PROOF_HASH);
    await cloneCampaign.connect(alice).vote(true);
    await time.increase(SEVEN_DAYS + 1);
    await cloneCampaign.finalizeMilestone();
    await cloneCampaign.connect(creator).withdrawMilestone();
    expect(await token.balanceOf(creator.address)).to.equal(parseFUSD(400));
  });

  it("measures before/after gas for custom errors vs revert strings", async function () {
    const RevertStrings = await ethers.getContractFactory("RevertStrings");
    const RevertCustomError = await ethers.getContractFactory("RevertCustomError");
    const GasMeter = await ethers.getContractFactory("GasMeter");

    const strContract = await RevertStrings.deploy();
    const errContract = await RevertCustomError.deploy();
    const meter = await GasMeter.deploy();

    const dataStr = strContract.interface.encodeFunctionData("check", [0]);
    const dataErr = errContract.interface.encodeFunctionData("check", [0]);

    const gasStr = await meter.measureRevert.staticCall(await strContract.getAddress(), dataStr);
    const gasErr = await meter.measureRevert.staticCall(await errContract.getAddress(), dataErr);
    console.log(`    RevertStrings gas: ${gasStr} | RevertCustomError gas: ${gasErr}`);
    expect(gasErr).to.be.lessThan(gasStr);
  });

  it("measures before/after gas for unpacked vs packed storage slots", async function () {
    const Unpacked = await ethers.getContractFactory("UnpackedStorage");
    const Packed = await ethers.getContractFactory("PackedStorage");

    const unpacked = await Unpacked.deploy();
    const packed = await Packed.deploy();

    const rUnpacked = await (await unpacked.set(100, 200, 300)).wait();
    const rPacked = await (await packed.set(100, 200, 300)).wait();

    console.log(
      `    UnpackedStorage.set gas: ${rUnpacked!.gasUsed} | PackedStorage.set gas: ${rPacked!.gasUsed}`
    );
    expect(rPacked!.gasUsed).to.be.lessThan(rUnpacked!.gasUsed);
  });
});
