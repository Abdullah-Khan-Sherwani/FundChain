import { useState } from 'react';
import { ethers } from 'ethers';
import { CAMPAIGN_ABI } from '../contracts/abis';
import { useToast } from './ToastProvider';
import { parseContractError } from '../lib/errors';
import { formatDateTime, formatToken } from '../lib/format';
import { useWallet } from '../wallet/WalletProvider';

export function VotePanel({ campaign, onSuccess }) {
  const { signer, chainId, tokenSymbol, tokenDecimals } = useWallet();
  const { showToast } = useToast();
  const [busy, setBusy] = useState('');

  const idx = campaign.currentMilestone;
  const milestone = campaign.milestones[idx];

  if (!milestone) {
    return (
      <div className="card">
        <p style={{ color: 'var(--text-muted)' }}>No active milestone available for voting.</p>
      </div>
    );
  }

  const totalVotes = milestone.votesFor + milestone.votesAgainst;
  const quorumTarget = campaign.totalPledged / 2n;
  const quorumPct =
    quorumTarget > 0n ? Math.min(100, Number((totalVotes * 10000n) / quorumTarget) / 100) : 0;
  const now = Math.floor(Date.now() / 1000);
  const votingOpen = milestone.votingDeadline > 0 && now <= milestone.votingDeadline && !milestone.approved;
  const votingEnded = milestone.votingDeadline > 0 && now > milestone.votingDeadline && !milestone.approved;

  async function runTx(actionName, fn) {
    if (!signer) return;
    setBusy(actionName);
    try {
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await fn(contract);
      await tx.wait();
      showToast({
        type: 'success',
        title: `${actionName} Confirmed`,
        message: `Transaction succeeded on Milestone #${idx + 1}.`,
        txHash: tx.hash,
        chainId,
      });
      if (onSuccess) onSuccess();
    } catch (err) {
      showToast({
        type: 'error',
        title: `${actionName} Failed`,
        message: parseContractError(err),
      });
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
          Milestone #{idx + 1} Governance ({milestone.percentage}% share)
        </h3>
        <span className={`badge ${milestone.approved ? 'badge-completed' : 'badge-active'}`}>
          {milestone.approved ? 'Approved' : milestone.votingDeadline ? 'Voting' : 'Pending Proof'}
        </span>
      </div>

      <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1rem' }}>
        {milestone.description}
      </p>

      <div className="grid-3" style={{ marginBottom: '1rem' }}>
        <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Your Voting Weight</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
            {formatToken(campaign.userPledge, tokenDecimals)} {tokenSymbol}
          </div>
        </div>
        <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Votes For / Against</div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>
            <span style={{ color: '#34d399' }}>{formatToken(milestone.votesFor, tokenDecimals)}</span>
            {' / '}
            <span style={{ color: '#f87171' }}>{formatToken(milestone.votesAgainst, tokenDecimals)}</span>
          </div>
        </div>
        <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Voting Deadline</div>
          <div style={{ fontSize: '0.92rem', fontWeight: 600 }}>
            {milestone.votingDeadline ? formatDateTime(milestone.votingDeadline) : 'Not started'}
          </div>
        </div>
      </div>

      <div style={{ marginBottom: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.35rem' }}>
          <span>Quorum Progress (50% of {formatToken(campaign.totalPledged, tokenDecimals)} {tokenSymbol})</span>
          <span style={{ fontWeight: 600 }}>{quorumPct.toFixed(1)}%</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${quorumPct}%` }} />
        </div>
      </div>

      {campaign.userHasVotedCurrent && (
        <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
          You have already cast your vote on Milestone #{idx + 1}.
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
        <button
          className="btn btn-success"
          disabled={!votingOpen || campaign.userPledge === 0n || campaign.userHasVotedCurrent || Boolean(busy)}
          onClick={() => runTx('Approve Vote', (c) => c.vote(true))}
        >
          {busy === 'Approve Vote' ? <span className="spinner" /> : 'Approve Milestone'}
        </button>

        <button
          className="btn btn-danger"
          disabled={!votingOpen || campaign.userPledge === 0n || campaign.userHasVotedCurrent || Boolean(busy)}
          onClick={() => runTx('Reject Vote', (c) => c.vote(false))}
        >
          {busy === 'Reject Vote' ? <span className="spinner" /> : 'Reject Milestone'}
        </button>

        {!milestone.extended && votingEnded && (
          <button
            className="btn btn-secondary"
            disabled={Boolean(busy)}
            onClick={() => runTx('Extend Voting', (c) => c.extendVoting())}
          >
            {busy === 'Extend Voting' ? <span className="spinner" /> : 'Extend Voting (+7d)'}
          </button>
        )}

        {votingEnded && (
          <button
            className="btn btn-primary"
            disabled={Boolean(busy)}
            onClick={() => runTx('Finalize Milestone', (c) => c.finalizeMilestone())}
          >
            {busy === 'Finalize Milestone' ? <span className="spinner" /> : 'Finalize Milestone'}
          </button>
        )}
      </div>
    </div>
  );
}
