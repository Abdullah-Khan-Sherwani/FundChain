import { useCallback, useEffect, useState } from 'react';
import { VotePanel } from '../components/VotePanel';
import { WalletGate } from '../components/WalletGate';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns } from '../lib/campaigns';
import { useWallet } from '../wallet/WalletProvider';

export function VotePage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, account } = useWallet();
  const [campaigns, setCampaigns] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !isConfigured) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchAllCampaigns(factoryAddress, provider, account);
      setCampaigns(list);
      if (!selectedAddress && list.length > 0) {
        const active = list.find((c) => c.state === 'Active') || list[0];
        setSelectedAddress(active.address);
      }
    } finally {
      setLoading(false);
    }
  }, [provider, factoryAddress, isConfigured, account, selectedAddress]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = campaigns.find((c) => c.address === selectedAddress);

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Milestone Voting</h1>
          <p className="page-subtitle">Vote on submitted milestone proofs with your weighted pledge</p>
        </div>
      </div>

      <WalletGate onOpenSettings={onOpenSettings}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : campaigns.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>No campaigns found.</div>
        ) : (
          <div style={{ maxWidth: '780px' }}>
            <div className="card" style={{ marginBottom: '1rem' }}>
              <label className="form-label">Select Campaign</label>
              <select
                className="form-select"
                style={{ marginTop: '0.4rem' }}
                value={selectedAddress}
                onChange={(e) => setSelectedAddress(e.target.value)}
              >
                {campaigns.map((c) => (
                  <option key={c.address} value={c.address}>
                    {c.title} ({c.state} — Milestone #{c.currentMilestone + 1})
                  </option>
                ))}
              </select>
            </div>
            {selected && <VotePanel campaign={selected} onSuccess={load} />}
          </div>
        )}
      </WalletGate>
    </div>
  );
}
