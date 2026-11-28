import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useToast } from '../components/ToastProvider';
import { WalletGate } from '../components/WalletGate';
import { CAMPAIGN_ABI } from '../contracts/abis';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns } from '../lib/campaigns';
import { parseContractError } from '../lib/errors';
import { formatToken } from '../lib/format';
import { useWallet } from '../wallet/WalletProvider';

export function RefundsPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, signer, account, chainId, tokenSymbol, tokenDecimals, refreshTokenInfo } = useWallet();
  const { showToast } = useToast();

  const [eligible, setEligible] = useState([]);
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !isConfigured || !account) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchAllCampaigns(factoryAddress, provider, account);
      const refundable = list.filter(
        (c) => (c.state === 'Failed' || c.state === 'Cancelled') && c.userPledge > 0n
      );
      setEligible(refundable);
    } finally {
      setLoading(false);
    }
  }, [provider, factoryAddress, isConfigured, account]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleClaim(campaign) {
    if (!signer) return;
    setBusy(campaign.address);
    try {
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await contract.claimRefund();
      await tx.wait();
      await refreshTokenInfo();
      showToast({
        type: 'success',
        title: 'Refund Claimed',
        message: `Refunded your share from ${campaign.title}.`,
        txHash: tx.hash,
        chainId,
      });
      load();
    } catch (err) {
      showToast({ type: 'error', title: 'Refund Failed', message: parseContractError(err) });
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Claim Refunds</h1>
          <p className="page-subtitle">Pull your unreleased FUSD share from Failed or Cancelled campaigns</p>
        </div>
      </div>

      <WalletGate onOpenSettings={onOpenSettings}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : eligible.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>
            No Failed or Cancelled campaigns with refundable balances found for your wallet.
          </div>
        ) : (
          <div className="grid-2">
            {eligible.map((c) => {
              const withdrawnPct = c.milestones
                .filter((m) => m.withdrawn)
                .reduce((acc, m) => acc + m.percentage, 0);
              const unreleasedPct = Math.max(0, 100 - withdrawnPct);
              const estimatedRefund =
                c.state === 'Failed' ? c.userPledge : (c.userPledge * BigInt(unreleasedPct)) / 100n;

              return (
                <div key={c.address} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>{c.title}</h3>
                    <span className={`badge badge-${c.state.toLowerCase()}`}>{c.state}</span>
                  </div>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.85rem' }}>
                    Your Pledge: {formatToken(c.userPledge, tokenDecimals)} {tokenSymbol} • Unreleased:{' '}
                    {unreleasedPct}%
                  </p>
                  <div style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem', color: '#a5b4fc' }}>
                    Refundable: ~{formatToken(estimatedRefund, tokenDecimals)} {tokenSymbol}
                  </div>
                  {c.userRefundClaimed ? (
                    <span className="badge badge-completed">Refund Already Claimed</span>
                  ) : (
                    <button
                      className="btn btn-primary"
                      disabled={busy === c.address}
                      onClick={() => handleClaim(c)}
                    >
                      {busy === c.address ? <span className="spinner" /> : 'Claim Refund'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </WalletGate>
    </div>
  );
}
