import {
  Contract,
  Interface,
  type ContractRunner,
  type Result,
  type TransactionReceipt,
} from "ethers";
import { CAMPAIGN_ABI, CAMPAIGN_FACTORY_ABI } from "../contracts/abis";
import type { CampaignDetail, CampaignSummary, Milestone } from "./types";

export function campaignContract(address: string, runner: ContractRunner): Contract {
  return new Contract(address, CAMPAIGN_ABI, runner);
}

async function readSummary(contract: Contract, address: string): Promise<CampaignSummary> {
  const [title, creator, goal, totalPledged, deadline, state] = await Promise.all([
    contract.title(),
    contract.creator(),
    contract.goal(),
    contract.totalPledged(),
    contract.deadline(),
    contract.currentState(),
  ]);

  return {
    address,
    title: String(title),
    creator: String(creator),
    goal: BigInt(goal),
    totalPledged: BigInt(totalPledged),
    deadline: Number(deadline),
    state: Number(state),
  };
}

export async function loadSummaries(
  addresses: string[],
  runner: ContractRunner,
): Promise<CampaignSummary[]> {
  return Promise.all(
    addresses.map((address) => readSummary(campaignContract(address, runner), address)),
  );
}

function toMilestone(raw: Result, index: number): Milestone {
  return {
    index,
    description: String(raw.description),
    percentage: Number(raw.percentage),
    proof: String(raw.proof),
    votingDeadline: Number(raw.votingDeadline),
    votesFor: BigInt(raw.votesFor),
    votesAgainst: BigInt(raw.votesAgainst),
    extended: Boolean(raw.extended),
    approved: Boolean(raw.approved),
    withdrawn: Boolean(raw.withdrawn),
  };
}

export async function loadDetail(
  address: string,
  runner: ContractRunner,
  account: string | null,
): Promise<CampaignDetail> {
  const contract = campaignContract(address, runner);
  const summary = await readSummary(contract, address);
  const rawMilestones = (await contract.getMilestones()) as Result[];
  const milestones = rawMilestones.map(toMilestone);

  let pledge = 0n;
  let refundClaimed = false;
  if (account) {
    const [pledged, claimed] = await Promise.all([
      contract.pledges(account),
      contract.refundClaimed(account),
    ]);
    pledge = BigInt(pledged);
    refundClaimed = Boolean(claimed);
  }

  return { ...summary, milestones, pledge, refundClaimed };
}

/** Reads the CampaignCreated event from a factory transaction receipt. */
export function findCreatedCampaign(
  receipt: TransactionReceipt,
  factoryAddress: string,
): string | null {
  const iface = new Interface(CAMPAIGN_FACTORY_ABI);
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== factoryAddress.toLowerCase()) continue;
    try {
      const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
      if (parsed?.name === "CampaignCreated") return String(parsed.args.campaign);
    } catch {
      // Log belongs to another contract/event.
    }
  }
  return null;
}
