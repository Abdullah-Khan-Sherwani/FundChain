import { computeProgress, formatTimeRemaining, formatToken, shortAddress } from '../lib/format';
import { navigate } from '../lib/router';

export function CampaignCard({ campaign }) {
  const pct = computeProgress(campaign.totalPledged, campaign.goal);
  const badgeClass = `badge badge-${campaign.state.toLowerCase()}`;

  return (
    <div
      className="card card-interactive"
      style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', cursor: 'pointer' }}
      onClick={() => navigate(`/campaign/${campaign.address}`)}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
        <h3 style={{ fontSize: '1.08rem', fontWeight: 700, lineHeight: 1.3 }}>{campaign.title}</h3>
        <span className={badgeClass}>{campaign.state}</span>
      </div>

      <p
        style={{
          color: 'var(--text-muted)',
          fontSize: '0.86rem',
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          minHeight: '2.6em',
        }}
      >
        {campaign.description || 'Milestone-based decentralized crowdfunding campaign.'}
      </p>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: '0.4rem' }}>
          <span>
            <strong>{formatToken(campaign.totalPledged)}</strong>{' '}
            <span style={{ color: 'var(--text-muted)' }}>/ {formatToken(campaign.goal)} FUSD</span>
          </span>
          <span style={{ color: '#a5b4fc', fontWeight: 600 }}>{pct.toFixed(1)}%</span>
        </div>
        <div className="progress-track">
          <div
            className={`progress-fill ${campaign.state === 'Completed' ? 'success' : ''}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          paddingTop: '0.45rem',
          borderTop: '1px solid var(--border)',
        }}
      >
        <span className="mono">By {shortAddress(campaign.creator)}</span>
        <span>{campaign.contributorCount} contributors</span>
        <span>{formatTimeRemaining(campaign.deadline)}</span>
      </div>
    </div>
  );
}
