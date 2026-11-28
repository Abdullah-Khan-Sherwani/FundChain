import { ethers, network } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying FundChain to ${network.name} with account: ${deployer.address}`);

  const MockStablecoin = await ethers.getContractFactory("MockStablecoin");
  const token = await MockStablecoin.deploy();
  await token.waitForDeployment();
  const tokenAddr = await token.getAddress();

  const CampaignFactory = await ethers.getContractFactory("CampaignFactory");
  const factory = await CampaignFactory.deploy(tokenAddr);
  await factory.waitForDeployment();
  const factoryAddr = await factory.getAddress();

  const CampaignCloneable = await ethers.getContractFactory("CampaignCloneable");
  const impl = await CampaignCloneable.deploy();
  await impl.waitForDeployment();
  const implAddr = await impl.getAddress();

  const CampaignCloneFactory = await ethers.getContractFactory("CampaignCloneFactory");
  const cloneFactory = await CampaignCloneFactory.deploy(tokenAddr, implAddr);
  await cloneFactory.waitForDeployment();
  const cloneFactoryAddr = await cloneFactory.getAddress();

  console.log("\nDeployed Contracts:");
  console.log("  MockStablecoin:      ", tokenAddr);
  console.log("  CampaignFactory:     ", factoryAddr);
  console.log("  CampaignCloneable:   ", implAddr);
  console.log("  CampaignCloneFactory:", cloneFactoryAddr);

  console.log("\nCopy into frontend/.env (or Vercel Environment Variables):");
  console.log(`VITE_TOKEN_ADDRESS=${tokenAddr}`);
  console.log(`VITE_FACTORY_ADDRESS=${factoryAddr}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
