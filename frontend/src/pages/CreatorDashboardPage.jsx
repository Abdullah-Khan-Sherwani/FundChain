import { useCallback, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { useToast } from '../components/ToastProvider';
import { WalletGate } from '../components/WalletGate';
import { CAMPAIGN_ABI } from '../contracts/abis';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns } from '../lib/campaigns';
import { parseContractError } from '../lib/errors';
import { formatToken, shortHash } from '../lib/format';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function CreatorDashboardPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, signer, account, chainId, tokenSymbol, tokenDecimals } = useWallet();
  const { showToast } = useToast();

  const [myCampaigns, setMyCampaigns] = useState([]);
  const [proofInputs, setProofInputs] = useState({});
  const [busyKey, setBusyKey] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!provider || !isConfigured || !account) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await fetchAllCampaigns(factoryAddress, provider, account);
      setMyCampaigns(list.filter((c) => c.creator.toLowerCase() === account.toLowerCase()));
    } finally {
      setLoading(false);
    }
  }, [provider, factoryAddress, isConfigured, account]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmitProof(campaign) {
    const proof = (proofInputs[campaign.address] || '').trim();
    if (!proof || !signer) return;
    setBusyKey(`submit-${campaign.address}`);
    try {
      const proofHash = ethers.keccak256(ethers.toUtf8Bytes(proof));
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await contract.submitMilestone(proof, proofHash);
      await tx.wait();
      showToast({
        type: 'success',
        title: 'Milestone Proof Submitted',
        message: `Voting window opened with proofHash ${shortHash(proofHash)}.`,
        txHash: tx.hash,
        chainId,
      });
      setProofInputs((prev) => ({ ...prev, [campaign.address]: '' }));
      load();
    } catch (err) {
      showToast({ type: 'error', title: 'Submission Failed', message: parseContractError(err) });
    } finally {
      setBusyKey('');
    }
  }

  async function handleAction(campaign, actionName, fn) {
    if (!signer) return;
    setBusyKey(`${actionName}-${campaign.address}`);
    try {
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await fn(contract);
      await tx.wait();
      showToast({
        type: 'success',
        title: `${actionName} Confirmed`,
        message: `Updated ${campaign.title}.`,
        txHash: tx.hash,
        chainId,
      });
      load();
    } catch (err) {
      showToast({ type: 'error', title: `${actionName} Failed`, message: parseContractError(err) });
    } finally {
      setBusyKey('');
    }
  }

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Creator Dashboard</h1>
          <p className="page-subtitle">Submit milestone evidence, finalize voting, and withdraw approved shares</p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/withdraw')}>
          Dedicated Withdraw View →
        </button>
      </div>

      <WalletGate onOpenSettings={onOpenSettings}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : myCampaigns.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '2.5rem' }}>
            <p style={{ color: 'var(--text-muted)', marginBottom: '1rem' }}>
              You haven&apos;t created any campaigns with this wallet.
            </p>
            <button className="btn btn-primary" onClick={() => navigate('/create')}>
              Create Your First Campaign
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {myCampaigns.map((c) => {
              const m = c.milestones[c.currentMilestone];
              const proofText = proofInputs[c.address] || '';
              const previewHash = proofText.trim()
                ? ethers.keccak256(ethers.toUtf8Bytes(proofText.trim()))
                : null;
              const now = Math.floor(Date.now() / 1000);
              const canSubmit = m && m.votingDeadline === 0 && !m.approved && c.state !== 'Failed' && c.state !== 'Cancelled';
              const canFinalize = m && m.votingDeadline > 0 && now > m.votingDeadline && !m.approved;
              const canWithdraw = m && m.approved && !m.withdrawn;

              return (
                <div key={c.address} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <div>
                      <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{c.title}</h2>
                      <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                        Raised: {formatToken(c.totalPledged, tokenDecimals)} / {formatToken(c.goal, tokenDecimals)}{' '}
                        {tokenSymbol} • Milestone #{c.currentMilestone + 1} of {c.milestones.length}
                      </div>
                    </div>
                    <span className={`badge badge-${c.state.toLowerCase()}`}>{c.state}</span>
                  </div>

                  {m && (
                    <div className="card" style={{ background: 'var(--bg-input)', marginBottom: '0.85rem' }}>
                      <div style={{ fontWeight: 600, marginBottom: '0.35rem' }}>
                        Current Milestone (#{m.index + 1} — {m.percentage}%): {m.description}
                      </div>

                      {canSubmit && (
                        <div style={{ marginTop: '0.75rem' }}>
                          <label className="form-label">Milestone Proof URL or Evidence Summary</label>
                          <input
                            className="form-input"
                            style={{ marginTop: '0.35rem', marginBottom: '0.45rem' }}
                            placeholder="https://github.com/... or IPFS CID"
                            value={proofText}
                            onChange={(e) => setProofInputs((prev) => ({ ...prev, [c.address]: e.target.value }))}
                          />
                          {previewHash && (
                            <div className="mono" style={{ fontSize: '0.76rem', color: '#a5b4fc', marginBottom: '0.6rem' }}>
                              Auto proofHash: {previewHash}
                            </div>
                          )}
                          <button
                            className="btn btn-primary btn-sm"
                            disabled={!proofText.trim() || Boolean(busyKey)}
                            onClick={() => handleSubmitProof(c)}
                          >
                            {busyKey === `submit-${c.address}` ? <span className="spinner" /> : 'Submit Proof & Open Voting'}
                          </button>
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '0.75rem' }}>
                        {canFinalize && (
                          <button
                            className="btn btn-secondary btn-sm"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleAction(c, 'Finalize Milestone', (ct) => ct.finalizeMilestone())}
                          >
                            {busyKey === `Finalize Milestone-${c.address}` ? <span className="spinner" /> : 'Finalize Voting'}
                          </button>
                        )}

                        {canWithdraw && (
                          <button
                            className="btn btn-success btn-sm"
                            disabled={Boolean(busyKey)}
                            onClick={() => handleAction(c, 'Withdraw Milestone', (ct) => ct.withdrawMilestone())}
                          >
                            {busyKey === `Withdraw Milestone-${c.address}` ? (
                              <span className="spinner" />
                            ) : (
                              `Withdraw ${m.percentage}% Share`
                            )}
                          </button>
                        )}
                      </div>
                    </div>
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
