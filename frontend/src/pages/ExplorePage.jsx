import { useEffect, useState } from 'react';
import { CampaignCard } from '../components/CampaignCard';
import { WalletGate } from '../components/WalletGate';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns } from '../lib/campaigns';
import { CAMPAIGN_STATES } from '../lib/format';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function ExplorePage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, account } = useWallet();

  const [campaigns, setCampaigns] = useState([]);
  const [filter, setFilter] = useState('All');
  const [search, setSearch] = useState('');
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
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [provider, factoryAddress, isConfigured, account]);

  const filtered = campaigns.filter((c) => {
    if (filter !== 'All' && c.state !== filter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Explore Campaigns</h1>
          <p className="page-subtitle">Browse all on-chain campaigns deployed through CampaignFactory</p>
        </div>
        <button className="btn btn-primary" onClick={() => navigate('/create')}>
          + Create Campaign
        </button>
      </div>

      <WalletGate onOpenSettings={onOpenSettings} requireWallet={false}>
        <div
          className="card"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {['All', ...CAMPAIGN_STATES].map((st) => (
              <button
                key={st}
                className={`btn btn-sm ${filter === st ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
          <input
            className="form-input"
            style={{ maxWidth: '280px' }}
            placeholder="Search title or 0x address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
            No matching campaigns found.
          </div>
        ) : (
          <div className="grid-3">
            {filtered.map((c) => (
              <CampaignCard key={c.address} campaign={c} />
            ))}
          </div>
        )}
      </WalletGate>
    </div>
  );
}
