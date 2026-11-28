const CUSTOM_ERROR_MESSAGES = {
  InvalidGoal: 'Campaign goal must be greater than zero.',
  InvalidDeadline: 'Campaign deadline must be in the future.',
  EmptyTitle: 'Campaign title cannot be empty.',
  InvalidMilestoneCount: 'Campaign must have between 2 and 5 milestones.',
  InvalidPercentage: 'Each milestone percentage must be greater than 0.',
  InvalidPercentageSum: 'Milestone percentages must sum to exactly 100%.',
  ZeroAmount: 'Amount must be greater than zero.',
  PledgingClosed: 'Pledging is closed for this campaign.',
  PledgingClosedError: 'Pledging is closed for this campaign.',
  NotCreator: 'Only the campaign creator can perform this action.',
  EmptyProof: 'Milestone proof link or description cannot be empty.',
  AllMilestonesSubmitted: 'All milestones have already been submitted.',
  PreviousMilestoneNotWithdrawn: 'Previous milestone must be withdrawn first.',
  VotingNotOpen: 'Voting is not currently open for this milestone.',
  VotingClosed: 'The voting window has already ended.',
  VotingStillOpen: 'Cannot finalize while the voting window is still open.',
  NotAContributor: 'Only contributors who pledged to this campaign can vote.',
  AlreadyVoted: 'You have already voted on this milestone.',
  MilestoneNotApproved: 'This milestone has not been approved yet.',
  AlreadyWithdrawn: 'This milestone has already been withdrawn.',
  RefundNotAvailable: 'Refunds are only available for Failed or Cancelled campaigns.',
  RefundAlreadyClaimed: 'You have already claimed your refund.',
  NothingToRefund: 'You have no refundable balance in this campaign.',
};

export function parseContractError(err) {
  if (!err) return 'Unknown error occurred.';
  if (err.code === 'ACTION_REJECTED' || err.code === 4001) {
    return 'Transaction was rejected in MetaMask.';
  }
  const msg = err.shortMessage || err.reason || err.message || String(err);
  for (const [key, friendly] of Object.entries(CUSTOM_ERROR_MESSAGES)) {
    if (msg.includes(key)) return friendly;
  }
  if (msg.includes('insufficient allowance')) {
    return 'Insufficient FUSD allowance. Complete Step 1 (Approve) first.';
  }
  if (msg.includes('transfer amount exceeds balance')) {
    return 'Insufficient FUSD balance. Use the Faucet in the navbar to mint test FUSD.';
  }
  if (msg.includes('user rejected')) {
    return 'Transaction was rejected in MetaMask.';
  }
  return msg.length > 180 ? `${msg.slice(0, 180)}...` : msg;
}
