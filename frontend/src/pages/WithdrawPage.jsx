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

export function WithdrawPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, signer, account, chainId, tokenSymbol, tokenDecimals } = useWallet();
  const { showToast } = useToast();

  const [withdrawable, setWithdrawable] = useState([]);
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
      const mine = list.filter((c) => c.creator.toLowerCase() === account.toLowerCase());
      const ready = mine.filter((c) => {
        const m = c.milestones[c.currentMilestone];
        return m && m.approved && !m.withdrawn;
      });
      setWithdrawable(ready);
    } finally {
      setLoading(false);
    }
  }, [provider, factoryAddress, isConfigured, account]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleWithdraw(campaign) {
    if (!signer) return;
    setBusy(campaign.address);
    try {
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await contract.withdrawMilestone();
      await tx.wait();
      showToast({
        type: 'success',
        title: 'Funds Withdrawn',
        message: `Withdrew approved milestone share from ${campaign.title}.`,
        txHash: tx.hash,
        chainId,
      });
      load();
    } catch (err) {
      showToast({ type: 'error', title: 'Withdrawal Failed', message: parseContractError(err) });
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Withdraw Approved Funds</h1>
          <p className="page-subtitle">Release approved milestone tranches to your creator wallet</p>
        </div>
      </div>

      <WalletGate onOpenSettings={onOpenSettings}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : withdrawable.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>
            No approved milestones are currently awaiting withdrawal.
          </div>
        ) : (
          <div className="grid-2">
            {withdrawable.map((c) => {
              const m = c.milestones[c.currentMilestone];
              const share = (c.totalPledged * BigInt(m.percentage)) / 100n;
              return (
                <div key={c.address} className="card">
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.35rem' }}>{c.title}</h3>
                  <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '0.85rem' }}>
                    Milestone #{m.index + 1} ({m.percentage}%): {m.description}
                  </p>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '1rem', color: '#34d399' }}>
                    {formatToken(share, tokenDecimals)} {tokenSymbol}
                  </div>
                  <button
                    className="btn btn-success"
                    disabled={busy === c.address}
                    onClick={() => handleWithdraw(c)}
                  >
                    {busy === c.address ? <span className="spinner" /> : 'Withdraw Milestone Funds'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </WalletGate>
    </div>
  );
}
