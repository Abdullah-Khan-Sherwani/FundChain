import { useCallback, useEffect, useState } from 'react';
import { PledgePanel } from '../components/PledgePanel';
import { VotePanel } from '../components/VotePanel';
import { WalletGate } from '../components/WalletGate';
import { fetchCampaignDetails } from '../lib/campaigns';
import {
  computeProgress,
  formatDateTime,
  formatTimeRemaining,
  formatToken,
  shortAddress,
  shortHash,
} from '../lib/format';
import { getExplorerAddressUrl } from '../lib/network';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function CampaignDetailPage({ address, onOpenSettings }) {
  const { provider, account, chainId, tokenSymbol, tokenDecimals } = useWallet();
  const [campaign, setCampaign] = useState(null);
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!provider || !address) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await fetchCampaignDetails(address, provider, account);
      setCampaign(data);
    } catch (err) {
      setError(err.message || 'Failed to load campaign.');
    } finally {
      setLoading(false);
    }
  }, [provider, address, account]);

  useEffect(() => {
    load();
  }, [load]);

  const pct = campaign ? computeProgress(campaign.totalPledged, campaign.goal) : 0;

  return (
    <div className="container page-shell">
      <button className="btn btn-secondary btn-sm" onClick={() => navigate('/explore')} style={{ marginBottom: '1rem' }}>
        ← Back to Explore
      </button>

      <WalletGate onOpenSettings={onOpenSettings} requireWallet={false}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : error || !campaign ? (
          <div className="alert alert-error">{error || 'Campaign not found.'}</div>
        ) : (
          <>
            <div className="card" style={{ marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <h1 className="page-title" style={{ fontSize: '1.65rem' }}>{campaign.title}</h1>
                    <span className={`badge badge-${campaign.state.toLowerCase()}`}>{campaign.state}</span>
                  </div>
                  <p style={{ color: 'var(--text-muted)', marginTop: '0.45rem' }}>{campaign.description}</p>
                </div>
                <div style={{ textAlign: 'right', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                  <div>
                    Contract:{' '}
                    {getExplorerAddressUrl(chainId, campaign.address) ? (
                      <a
                        href={getExplorerAddressUrl(chainId, campaign.address)}
                        target="_blank"
                        rel="noreferrer"
                        className="mono"
                        style={{ color: '#a5b4fc' }}
                      >
                        {shortAddress(campaign.address)} ↗
                      </a>
                    ) : (
                      <span className="mono">{shortAddress(campaign.address)}</span>
                    )}
                  </div>
                  <div>
                    Creator: <span className="mono">{shortAddress(campaign.creator)}</span>
                  </div>
                </div>
              </div>

              <div className="grid-4" style={{ marginBottom: '1rem' }}>
                <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Total Pledged</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                    {formatToken(campaign.totalPledged, tokenDecimals)} / {formatToken(campaign.goal, tokenDecimals)}{' '}
                    {tokenSymbol}
                  </div>
                </div>
                <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Contributors</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>{campaign.contributorCount}</div>
                </div>
                <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Your Pledge</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
                    {formatToken(campaign.userPledge, tokenDecimals)} {tokenSymbol}
                  </div>
                </div>
                <div className="card" style={{ padding: '0.9rem', background: 'var(--bg-input)' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Funding Deadline</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                    {formatTimeRemaining(campaign.deadline)}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    {formatDateTime(campaign.deadline)}
                  </div>
                </div>
              </div>

              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>

            <div className="tabs" style={{ marginBottom: '1.25rem' }}>
              <button className={`tab-btn ${tab === 'overview' ? 'active' : ''}`} onClick={() => setTab('overview')}>
                Milestones Timeline
              </button>
              <button className={`tab-btn ${tab === 'pledge' ? 'active' : ''}`} onClick={() => setTab('pledge')}>
                Token Pledging
              </button>
              <button className={`tab-btn ${tab === 'vote' ? 'active' : ''}`} onClick={() => setTab('vote')}>
                Milestone Voting
              </button>
            </div>

            {tab === 'overview' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {campaign.milestones.map((m) => {
                  const totalVotes = m.votesFor + m.votesAgainst;
                  const quorumTarget = campaign.totalPledged / 2n;
                  const qPct =
                    quorumTarget > 0n ? Math.min(100, Number((totalVotes * 10000n) / quorumTarget) / 100) : 0;

                  return (
                    <div key={m.index} className="card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                          Milestone #{m.index + 1}: {m.description}
                        </h3>
                        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                          <span className="badge badge-active">{m.percentage}%</span>
                          {m.withdrawn ? (
                            <span className="badge badge-completed">Withdrawn</span>
                          ) : m.approved ? (
                            <span className="badge badge-completed">Approved</span>
                          ) : m.votingDeadline > 0 ? (
                            <span className="badge badge-funding">Voting</span>
                          ) : (
                            <span className="badge badge-funding">Pending</span>
                          )}
                        </div>
                      </div>

                      {m.proof && (
                        <div style={{ fontSize: '0.86rem', marginBottom: '0.6rem' }}>
                          <div>
                            <strong>Proof:</strong>{' '}
                            {m.proof.startsWith('http') ? (
                              <a
                                href={m.proof}
                                target="_blank"
                                rel="noreferrer"
                                style={{ color: '#a5b4fc', textDecoration: 'underline' }}
                              >
                                {m.proof} ↗
                              </a>
                            ) : (
                              <span>{m.proof}</span>
                            )}
                          </div>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }} className="mono">
                            On-chain proofHash: {shortHash(m.proofHash)}
                          </div>
                        </div>
                      )}

                      {m.votingDeadline > 0 && (
                        <div style={{ marginTop: '0.5rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: '0.3rem' }}>
                            <span>
                              For: {formatToken(m.votesFor, tokenDecimals)} | Against:{' '}
                              {formatToken(m.votesAgainst, tokenDecimals)}
                            </span>
                            <span>Quorum: {qPct.toFixed(1)}%</span>
                          </div>
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${qPct}%` }} />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'pledge' && <PledgePanel campaign={campaign} onSuccess={load} />}
            {tab === 'vote' && <VotePanel campaign={campaign} onSuccess={load} />}
          </>
        )}
      </WalletGate>
    </div>
  );
}
