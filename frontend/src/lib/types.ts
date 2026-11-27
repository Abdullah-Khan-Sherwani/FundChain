export interface CampaignSummary {
  address: string;
  title: string;
  creator: string;
  goal: bigint;
  totalPledged: bigint;
  deadline: number;
  state: number;
}

export interface Milestone {
  index: number;
  description: string;
  percentage: number;
  proof: string;
  votingDeadline: number;
  votesFor: bigint;
  votesAgainst: bigint;
  extended: boolean;
  approved: boolean;
  withdrawn: boolean;
}

export interface CampaignDetail extends CampaignSummary {
  milestones: Milestone[];
  pledge: bigint;
  refundClaimed: boolean;
}

export const CampaignState = {
  Funding: 0,
  Failed: 1,
  Active: 2,
  Completed: 3,
  Cancelled: 4,
} as const;

const STATE_LABELS = ["Funding", "Failed", "Active", "Completed", "Cancelled"];

export function campaignStateLabel(state: number): string {
  return STATE_LABELS[state] ?? `State ${state}`;
}

/** First milestone that has not been approved or withdrawn. */
export function pendingMilestone(milestones: Milestone[]): Milestone | null {
  return milestones.find((milestone) => !milestone.approved && !milestone.withdrawn) ?? null;
}

/** First milestone with an open or finished voting window that still needs a result. */
export function votableMilestone(milestones: Milestone[]): Milestone | null {
  return (
    milestones.find(
      (milestone) => milestone.votingDeadline > 0 && !milestone.approved && !milestone.withdrawn,
    ) ?? null
  );
}

/** First milestone whose funds have been approved but not withdrawn yet. */
export function withdrawableMilestone(milestones: Milestone[]): Milestone | null {
  return milestones.find((milestone) => milestone.approved && !milestone.withdrawn) ?? null;
}
