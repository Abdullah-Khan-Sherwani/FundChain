import { ethers } from 'ethers';
import { CAMPAIGN_ABI, CAMPAIGN_FACTORY_ABI } from '../contracts/abis';
import { CAMPAIGN_STATES } from './format';

export async function fetchCampaignDetails(address, provider, userAddress = null) {
  const contract = new ethers.Contract(address, CAMPAIGN_ABI, provider);
  const [
    title,
    description,
    creator,
    goal,
    deadline,
    totalPledged,
    contributorCount,
    currentMilestone,
    stateIdx,
    rawMilestones,
  ] = await Promise.all([
    contract.title(),
    contract.description(),
    contract.creator(),
    contract.goal(),
    contract.deadline(),
    contract.totalPledged(),
    contract.contributorCount(),
    contract.currentMilestone(),
    contract.currentState(),
    contract.getMilestones(),
  ]);

  let userPledge = 0n;
  let userRefundClaimed = false;
  let userHasVotedCurrent = false;

  if (userAddress) {
    [userPledge, userRefundClaimed] = await Promise.all([
      contract.pledges(userAddress),
      contract.refundClaimed(userAddress),
    ]);
    const idx = Number(currentMilestone);
    if (idx < rawMilestones.length) {
      userHasVotedCurrent = await contract.hasVoted(idx, userAddress);
    }
  }

  const milestones = rawMilestones.map((m, index) => ({
    index,
    description: m.description,
    percentage: Number(m.percentage),
    proof: m.proof,
    proofHash: m.proofHash,
    votingDeadline: Number(m.votingDeadline),
    votesFor: m.votesFor,
    votesAgainst: m.votesAgainst,
    extended: Boolean(m.extended),
    approved: Boolean(m.approved),
    withdrawn: Boolean(m.withdrawn),
  }));

  const stateIndex = Number(stateIdx);

  return {
    address,
    title,
    description,
    creator,
    goal,
    deadline: Number(deadline),
    totalPledged,
    contributorCount: Number(contributorCount),
    currentMilestone: Number(currentMilestone),
    stateIndex,
    state: CAMPAIGN_STATES[stateIndex] || 'Unknown',
    milestones,
    userPledge,
    userRefundClaimed,
    userHasVotedCurrent,
  };
}

export async function fetchAllCampaigns(factoryAddress, provider, userAddress = null) {
  if (!ethers.isAddress(factoryAddress) || !provider) return [];
  const factory = new ethers.Contract(factoryAddress, CAMPAIGN_FACTORY_ABI, provider);
  const addresses = await factory.getCampaigns();
  const list = await Promise.all(
    [...addresses].reverse().map((addr) => fetchCampaignDetails(addr, provider, userAddress))
  );
  return list;
}

export async function fetchTransactionHistory(factoryAddress, campaigns, provider) {
  if (!ethers.isAddress(factoryAddress) || !provider) return [];

  const events = [];
  const factory = new ethers.Contract(factoryAddress, CAMPAIGN_FACTORY_ABI, provider);

  try {
    const createdLogs = await factory.queryFilter(factory.filters.CampaignCreated());
    for (const log of createdLogs) {
      events.push({
        id: `${log.transactionHash}-${log.index}`,
        txHash: log.transactionHash,
        blockNumber: log.blockNumber,
        logIndex: log.index,
        type: 'CampaignCreated',
        campaignAddress: log.args.campaign,
        campaignTitle: log.args.title,
        actor: log.args.creator,
        amount: log.args.goal,
        detail: `Goal: ${ethers.formatUnits(log.args.goal, 18)} FUSD`,
      });
    }
  } catch {
    // Ignore log query failure if factory not deployed on current network
  }

  await Promise.all(
    campaigns.map(async (c) => {
      const contract = new ethers.Contract(c.address, CAMPAIGN_ABI, provider);
      const queries = [
        { name: 'Pledged', filter: contract.filters.Pledged() },
        { name: 'MilestoneSubmitted', filter: contract.filters.MilestoneSubmitted() },
        { name: 'Voted', filter: contract.filters.Voted() },
        { name: 'VotingExtended', filter: contract.filters.VotingExtended() },
        { name: 'MilestoneFinalized', filter: contract.filters.MilestoneFinalized() },
        { name: 'MilestoneWithdrawn', filter: contract.filters.MilestoneWithdrawn() },
        { name: 'RefundClaimed', filter: contract.filters.RefundClaimed() },
      ];

      await Promise.all(
        queries.map(async ({ name, filter }) => {
          try {
            const logs = await contract.queryFilter(filter);
            for (const log of logs) {
              let actor = '';
              let amount = null;
              let detail = '';

              if (name === 'Pledged') {
                actor = log.args.contributor;
                amount = log.args.amount;
                detail = 'Pledged FUSD';
              } else if (name === 'MilestoneSubmitted') {
                actor = c.creator;
                detail = `Milestone #${Number(log.args.milestoneIndex) + 1} proof submitted`;
              } else if (name === 'Voted') {
                actor = log.args.voter;
                amount = log.args.weight;
                detail = `Voted ${log.args.approve ? 'Approve' : 'Reject'} on M#${Number(log.args.milestoneIndex) + 1}`;
              } else if (name === 'VotingExtended') {
                actor = c.creator;
                detail = `Extended voting on M#${Number(log.args.milestoneIndex) + 1}`;
              } else if (name === 'MilestoneFinalized') {
                actor = '';
                detail = `M#${Number(log.args.milestoneIndex) + 1} ${log.args.approved ? 'Approved' : 'Rejected'}`;
              } else if (name === 'MilestoneWithdrawn') {
                actor = log.args.creator;
                amount = log.args.amount;
                detail = `Withdrew M#${Number(log.args.milestoneIndex) + 1} share`;
              } else if (name === 'RefundClaimed') {
                actor = log.args.contributor;
                amount = log.args.amount;
                detail = 'Claimed refund';
              }

              events.push({
                id: `${log.transactionHash}-${log.index}`,
                txHash: log.transactionHash,
                blockNumber: log.blockNumber,
                logIndex: log.index,
                type: name,
                campaignAddress: c.address,
                campaignTitle: c.title,
                actor,
                amount,
                detail,
              });
            }
          } catch {
            // Skip failed event query
          }
        })
      );
    })
  );

  // Deduplicate block lookups for timestamps
  const uniqueBlocks = [...new Set(events.map((e) => e.blockNumber))];
  const blockTimestamps = {};
  await Promise.all(
    uniqueBlocks.map(async (bn) => {
      try {
        const block = await provider.getBlock(bn);
        if (block) blockTimestamps[bn] = block.timestamp;
      } catch {
        // Ignore
      }
    })
  );

  return events
    .map((e) => ({ ...e, timestamp: blockTimestamps[e.blockNumber] || null }))
    .sort((a, b) => b.blockNumber - a.blockNumber || b.logIndex - a.logIndex);
}
