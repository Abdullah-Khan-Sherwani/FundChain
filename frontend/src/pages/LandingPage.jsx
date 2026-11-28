import { useEffect, useState } from 'react';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns } from '../lib/campaigns';
import { formatToken } from '../lib/format';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function LandingPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, account, connect, isConnecting, tokenSymbol, tokenDecimals } = useWallet();
  const [stats, setStats] = useState({ total: 0, active: 0, completed: 0, raised: 0n });

  useEffect(() => {
    async function loadStats() {
      if (!provider || !isConfigured) return;
      try {
        const list = await fetchAllCampaigns(factoryAddress, provider, account);
        const active = list.filter((c) => c.state === 'Active' || c.state === 'Funding').length;
        const completed = list.filter((c) => c.state === 'Completed').length;
        const raised = list.reduce((acc, c) => acc + c.totalPledged, 0n);
        setStats({ total: list.length, active, completed, raised });
      } catch {
        // Keep zeroed stats if network not ready
      }
    }
    loadStats();
  }, [provider, factoryAddress, isConfigured, account]);

  return (
    <div className="container">
      <section className="hero">
        <div className="hero-badge">FundChain v2 • Milestone-Escrowed Crowdfunding</div>
        <h1 className="hero-title">
          <span className="hero-gradient">Trustless Milestone Funding</span> Governed by Contributors
        </h1>
        <p className="hero-desc">
          Launch decentralized campaigns in FUSD, lock funds in immutable smart-contract escrow, and release
          milestone tranches only when weighted contributor voting approves verified proof.
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '0.85rem' }}>
          {!account ? (
            <button className="btn btn-primary" onClick={connect} disabled={isConnecting}>
              {isConnecting ? <span className="spinner" /> : 'Connect MetaMask'}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={() => navigate('/dashboard')}>
              Open Dashboard
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => navigate('/explore')}>
            Explore Campaigns
          </button>
          {!isConfigured && (
            <button className="btn btn-secondary" onClick={onOpenSettings}>
              Configure Contracts
            </button>
          )}
        </div>
      </section>

      <section className="grid-4" style={{ marginBottom: '2.5rem' }}>
        <div className="card">
          <div className="stat-value">{stats.total}</div>
          <div className="stat-label">Total Campaigns</div>
        </div>
        <div className="card">
          <div className="stat-value">{stats.active}</div>
          <div className="stat-label">Funding & Active</div>
        </div>
        <div className="card">
          <div className="stat-value">{stats.completed}</div>
          <div className="stat-label">Completed</div>
        </div>
        <div className="card">
          <div className="stat-value">
            {formatToken(stats.raised, tokenDecimals, 0)} {tokenSymbol}
          </div>
          <div className="stat-label">Total Value Pledged</div>
        </div>
      </section>

      <section style={{ marginBottom: '3rem' }}>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 700, marginBottom: '1rem' }}>How FundChain Works</h2>
        <div className="grid-3">
          <div className="card">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.45rem' }}>1. Create & Pledge</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Creators define 2–5 milestones summing to 100%. Backers approve and pledge FUSD into an isolated
              Campaign contract.
            </p>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.45rem' }}>2. Proof & Weighted Vote</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Creators submit milestone proof and an on-chain keccak256 proofHash. Backers vote with weight equal to
              their pledge.
            </p>
          </div>
          <div className="card">
            <h3 style={{ fontSize: '1.05rem', marginBottom: '0.45rem' }}>3. Release or Refund</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Approved milestones unlock creator withdrawals. If funding fails or a vote fails, backers pull their
              unreleased refund.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
