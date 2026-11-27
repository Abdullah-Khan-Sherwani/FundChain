import { id } from "ethers";

// Friendly text for the custom errors the contracts are expected to revert
// with. Names are matched when ethers can decode them; otherwise the 4-byte
// selector is matched against the signatures below.
const ERROR_MESSAGES: Record<string, string> = {
  DeadlinePassed: "The campaign deadline has passed.",
  DeadlineNotPassed: "The deadline has not passed yet.",
  VotingNotStarted: "Voting has not started for this milestone.",
  VotingStillOpen: "The voting window is still open.",
  VotingClosed: "The voting window has closed.",
  NotContributor: "Your wallet is not a contributor to this campaign.",
  AlreadyVoted: "You have already voted on this milestone.",
  NotCreator: "Only the campaign creator can do this.",
  AlreadyWithdrawn: "This milestone has already been withdrawn.",
  NothingToClaim: "There is nothing to claim.",
  AlreadyClaimed: "You have already claimed your refund.",
  NoPledge: "Your wallet has no pledge in this campaign.",
  GoalNotReached: "The funding goal was not reached.",
  GoalReached: "The funding goal has already been reached.",
  FundingEnded: "Funding has ended for this campaign.",
  FundingNotEnded: "Funding has not ended yet.",
  InvalidState: "This action is not allowed in the campaign's current state.",
  MilestoneNotApproved: "The milestone has not been approved yet.",
  NoActiveMilestone: "There is no active milestone.",
  AlreadyFinalized: "This milestone has already been finalized.",
  ExtensionAlreadyUsed: "The voting window has already been extended once.",
  QuorumNotReached: "Quorum was not reached, so the milestone cannot be finalized yet.",
  InvalidMilestones: "Provide between 2 and 5 milestones.",
  InvalidMilestoneCount: "Provide between 2 and 5 milestones.",
  InvalidPercentages: "Milestone percentages must each be above 0 and sum to 100.",
  InvalidGoal: "The funding goal must be greater than zero.",
  InvalidDeadline: "The deadline must be in the future.",
  NotFailed: "Refunds are only available for failed or cancelled campaigns.",
  CampaignNotFailed: "Refunds are only available for failed or cancelled campaigns.",
};

const SIGNATURE_MESSAGES: Record<string, string> = {
  "ERC20InsufficientAllowance(address,uint256,uint256)": "Approve more FUSD before pledging.",
  "ERC20InsufficientBalance(address,uint256,uint256)": "Your FUSD balance is too low.",
};

const SELECTOR_MESSAGES = new Map<string, string>();
for (const [name, message] of Object.entries(ERROR_MESSAGES)) {
  SELECTOR_MESSAGES.set(id(`${name}()`).slice(0, 10).toLowerCase(), message);
}
for (const [signature, message] of Object.entries(SIGNATURE_MESSAGES)) {
  SELECTOR_MESSAGES.set(id(signature).slice(0, 10).toLowerCase(), message);
}

interface RpcError {
  code?: string | number;
  shortMessage?: string;
  reason?: string;
  message?: string;
  data?: unknown;
  revert?: { name?: string; args?: unknown[] };
  info?: { error?: { data?: unknown; message?: string } };
  error?: { data?: unknown; message?: string };
}

const TEXT_RULES: Array<[RegExp, string]> = [
  [/user rejected|user denied|action_rejected/i, "Transaction rejected in your wallet."],
  [/insufficient funds/i, "Insufficient funds to pay for gas."],
  [/already voted/i, "You have already voted on this milestone."],
  [/not a contributor|not contributor|no pledge/i, "Your wallet is not a contributor to this campaign."],
  [
    /deadline (has )?passed|campaign (has )?ended|funding (has )?ended/i,
    "The campaign deadline has passed.",
  ],
  [/voting (window )?(is )?(still )?open|voting not (yet )?closed/i, "The voting window is still open."],
  [/quorum/i, "Quorum was not reached."],
  [/insufficient allowance|allowance/i, "Approve more FUSD before pledging."],
];

function friendlyText(text: string): string {
  const cleaned = text.replace(/^execution reverted:?\s*/i, "").trim();
  for (const [pattern, message] of TEXT_RULES) {
    if (pattern.test(cleaned)) return message;
  }
  return cleaned || "Transaction failed.";
}

function asHex(value: unknown): string | null {
  if (typeof value === "string" && value.startsWith("0x")) return value;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return asHex(record.data) ?? asHex(record.originalError);
  }
  return null;
}

export function decodeError(error: unknown): string {
  if (!error || typeof error !== "object") return "Transaction failed.";
  const err = error as RpcError;

  if (err.code === "ACTION_REJECTED" || err.code === 4001) {
    return "Transaction rejected in your wallet.";
  }
  if (err.code === "INSUFFICIENT_FUNDS") {
    return "Insufficient funds to pay for gas.";
  }

  const name = err.revert?.name;
  if (name && ERROR_MESSAGES[name]) return ERROR_MESSAGES[name];

  const data = asHex(err.data) ?? asHex(err.error?.data) ?? asHex(err.info?.error?.data);
  if (data && data.length >= 10) {
    const message = SELECTOR_MESSAGES.get(data.slice(0, 10).toLowerCase());
    if (message) return message;
  }

  if (typeof err.reason === "string" && err.reason.trim()) return friendlyText(err.reason);
  const firstArg = err.revert?.args?.[0];
  if (typeof firstArg === "string" && firstArg.trim()) return friendlyText(firstArg);
  if (err.shortMessage) return friendlyText(err.shortMessage);
  if (err.message) return friendlyText(err.message);
  return "Transaction failed.";
}
