import { useEffect, useState } from 'react';
import { CampaignCard } from '../components/CampaignCard';
import { WalletGate } from '../components/WalletGate';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns, fetchTransactionHistory } from '../lib/campaigns';
import { computeProgress, formatToken, shortHash } from '../lib/format';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function DashboardPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, account, tokenSymbol, tokenDecimals } = useWallet();

  const [campaigns, setCampaigns] = useState([]);
  const [recentTx, setRecentTx] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!provider || !isConfigured) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const list = await fetchAllCampaigns(factoryAddress, provider, account);
        setCampaigns(list);
        const history = await fetchTransactionHistory(factoryAddress, list, provider);
        setRecentTx(history.slice(0, 6));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [provider, factoryAddress, isConfigured, account]);

  const activeCount = campaigns.filter((c) => c.state === 'Active' || c.state === 'Funding').length;
  const completedCount = campaigns.filter((c) => c.state === 'Completed').length;
  const totalRaised = campaigns.reduce((acc, c) => acc + c.totalPledged, 0n);

  const myContributions = campaigns.filter((c) => c.userPledge > 0n);
  const myCreated = account
    ? campaigns.filter((c) => c.creator.toLowerCase() === account.toLowerCase())
    : [];

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Protocol Dashboard</h1>
          <p className="page-subtitle">Real-time overview of campaigns, funding progress, and your activity</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/create')}>
          + New Campaign
        </button>
      </div>

      <WalletGate onOpenSettings={onOpenSettings} requireWallet={false}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : (
          <>
            <div className="grid-4" style={{ marginBottom: '1.5rem' }}>
              <div className="card">
                <div className="stat-value">{campaigns.length}</div>
                <div className="stat-label">Total Campaigns</div>
              </div>
              <div className="card">
                <div className="stat-value">{activeCount}</div>
                <div className="stat-label">Active & Funding</div>
              </div>
              <div className="card">
                <div className="stat-value">{completedCount}</div>
                <div className="stat-label">Completed</div>
              </div>
              <div className="card">
                <div className="stat-value">
                  {formatToken(totalRaised, tokenDecimals, 0)} {tokenSymbol}
                </div>
                <div className="stat-label">Total Funds Raised</div>
              </div>
            </div>

            <div className="grid-2" style={{ marginBottom: '1.5rem' }}>
              <div className="card">
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '1rem' }}>
                  Funding Progress by Campaign
                </h2>
                {campaigns.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)' }}>No campaigns deployed yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                    {campaigns.slice(0, 5).map((c) => {
                      const pct = computeProgress(c.totalPledged, c.goal);
                      return (
                        <div key={c.address} style={{ cursor: 'pointer' }} onClick={() => navigate(`/campaign/${c.address}`)}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', marginBottom: '0.3rem' }}>
                            <span style={{ fontWeight: 600 }}>{c.title}</span>
                            <span style={{ color: '#a5b4fc' }}>{pct.toFixed(1)}%</span>
                          </div>
                          <div className="progress-track">
                            <div className="progress-fill" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                  <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Recent On-Chain Transactions</h2>
                  <button className="btn btn-secondary btn-sm" onClick={() => navigate('/history')}>
                    View All
                  </button>
                </div>
                {recentTx.length === 0 ? (
                  <p style={{ color: 'var(--text-muted)' }}>No on-chain events found yet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {recentTx.map((tx) => (
                      <div
                        key={tx.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.84rem',
                          paddingBottom: '0.55rem',
                          borderBottom: '1px solid var(--border)',
                        }}
                      >
                        <div>
                          <strong>{tx.type}</strong>
                          <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>{tx.campaignTitle}</div>
                        </div>
                        <span className="mono" style={{ color: '#a5b4fc', fontSize: '0.78rem' }}>
                          {shortHash(tx.txHash)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {account && (
              <div className="grid-2">
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                    Your Contributions ({myContributions.length})
                  </h2>
                  {myContributions.length === 0 ? (
                    <div className="card" style={{ color: 'var(--text-muted)' }}>
                      You have not pledged to any campaigns yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      {myContributions.map((c) => (
                        <CampaignCard key={c.address} campaign={c} />
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.85rem' }}>
                    Your Created Campaigns ({myCreated.length})
                  </h2>
                  {myCreated.length === 0 ? (
                    <div className="card" style={{ color: 'var(--text-muted)' }}>
                      You have not created any campaigns yet.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                      {myCreated.map((c) => (
                        <CampaignCard key={c.address} campaign={c} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </WalletGate>
    </div>
  );
}
