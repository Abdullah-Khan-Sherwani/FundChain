// Human-readable ABIs for the three FundChain contracts. This file is the
// single source of truth for every contract call made by the app.

export const MOCK_STABLECOIN_ABI = [
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function faucet()",
];

export const CAMPAIGN_FACTORY_ABI = [
  "function createCampaign(string title, uint256 goal, uint256 deadline, string[] milestoneDescriptions, uint8[] milestonePercentages) returns (address)",
  "function getCampaigns() view returns (address[])",
  "function getCampaignCount() view returns (uint256)",
  "event CampaignCreated(address indexed campaign, address indexed creator, string title, uint256 goal, uint256 deadline)",
];

export const CAMPAIGN_ABI = [
  "function title() view returns (string)",
  "function creator() view returns (address)",
  "function goal() view returns (uint256)",
  "function deadline() view returns (uint256)",
  "function totalPledged() view returns (uint256)",
  "function currentState() view returns (uint8)",
  "function pledges(address) view returns (uint256)",
  "function refundClaimed(address) view returns (bool)",
  "function getMilestones() view returns (tuple(string description, uint8 percentage, string proof, uint64 votingDeadline, uint256 votesFor, uint256 votesAgainst, bool extended, bool approved, bool withdrawn)[])",
  "function pledge(uint256 amount)",
  "function submitMilestone(string proof)",
  "function vote(bool approve)",
  "function finalizeMilestone()",
  "function withdrawMilestone()",
  "function claimRefund()",
];
