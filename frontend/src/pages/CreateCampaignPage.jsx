import { useState } from 'react';
import { ethers } from 'ethers';
import { useToast } from '../components/ToastProvider';
import { WalletGate } from '../components/WalletGate';
import { CAMPAIGN_FACTORY_ABI } from '../contracts/abis';
import { useConfig } from '../contracts/config';
import { parseContractError } from '../lib/errors';
import { parseToken } from '../lib/format';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function CreateCampaignPage({ onOpenSettings }) {
  const { factoryAddress } = useConfig();
  const { signer, chainId, tokenSymbol, tokenDecimals } = useWallet();
  const { showToast } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [goal, setGoal] = useState('');
  const [deadlineLocal, setDeadlineLocal] = useState('');
  const [milestones, setMilestones] = useState([
    { description: 'Prototype & Architecture', percentage: 40 },
    { description: 'Final Delivery & Audit', percentage: 60 },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const totalPct = milestones.reduce((sum, m) => sum + Number(m.percentage || 0), 0);

  function addMilestone() {
    if (milestones.length >= 5) return;
    setMilestones([...milestones, { description: '', percentage: 0 }]);
  }

  function removeMilestone(idx) {
    if (milestones.length <= 2) return;
    setMilestones(milestones.filter((_, i) => i !== idx));
  }

  function updateMilestone(idx, field, value) {
    setMilestones(milestones.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!signer) return;
    if (totalPct !== 100) {
      showToast({
        type: 'error',
        title: 'Invalid Milestone Percentages',
        message: `Percentages currently sum to ${totalPct}%. They must sum to 100%.`,
      });
      return;
    }

    const deadlineUnix = Math.floor(new Date(deadlineLocal).getTime() / 1000);
    if (!deadlineUnix || deadlineUnix <= Math.floor(Date.now() / 1000)) {
      showToast({
        type: 'error',
        title: 'Invalid Deadline',
        message: 'Deadline must be in the future.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const factory = new ethers.Contract(factoryAddress, CAMPAIGN_FACTORY_ABI, signer);
      const goalWei = parseToken(goal, tokenDecimals);
      const descriptions = milestones.map((m) => m.description.trim());
      const percentages = milestones.map((m) => Number(m.percentage));

      const tx = await factory.createCampaign(
        title.trim(),
        description.trim(),
        goalWei,
        deadlineUnix,
        descriptions,
        percentages
      );
      const receipt = await tx.wait();
      showToast({
        type: 'success',
        title: 'Campaign Created!',
        message: `"${title}" is now live on-chain.`,
        txHash: receipt.hash,
        chainId,
      });
      navigate('/explore');
    } catch (err) {
      showToast({ type: 'error', title: 'Creation Failed', message: parseContractError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Campaign</h1>
          <p className="page-subtitle">Deploy an immutable milestone-escrowed campaign via CampaignFactory</p>
        </div>
      </div>

      <WalletGate onOpenSettings={onOpenSettings}>
        <form onSubmit={handleSubmit} className="card" style={{ maxWidth: '780px' }}>
          <div className="form-group">
            <label className="form-label">Campaign Title</label>
            <input
              required
              className="form-input"
              placeholder="e.g. Open-Source Hardware Wallet"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Campaign Description</label>
            <textarea
              required
              rows={3}
              className="form-textarea"
              placeholder="Describe the project scope, deliverables, and how funds will be used..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid-2">
            <div className="form-group">
              <label className="form-label">Funding Goal ({tokenSymbol})</label>
              <input
                required
                type="number"
                min="1"
                step="any"
                className="form-input"
                placeholder="e.g. 5000"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="form-label">Funding Deadline</label>
              <input
                required
                type="datetime-local"
                className="form-input"
                value={deadlineLocal}
                onChange={(e) => setDeadlineLocal(e.target.value)}
              />
            </div>
          </div>

          <div style={{ marginTop: '1rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Milestones (2–5)</h3>
                <span className="form-hint">
                  Total allocation:{' '}
                  <strong style={{ color: totalPct === 100 ? '#34d399' : '#f87171' }}>{totalPct}%</strong> / 100%
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={addMilestone}
                disabled={milestones.length >= 5}
              >
                + Add Milestone
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {milestones.map((m, i) => (
                <div
                  key={i}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 120px auto',
                    gap: '0.65rem',
                    alignItems: 'center',
                  }}
                >
                  <input
                    required
                    className="form-input"
                    placeholder={`Milestone #${i + 1} deliverable`}
                    value={m.description}
                    onChange={(e) => updateMilestone(i, 'description', e.target.value)}
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    max="100"
                    className="form-input"
                    placeholder="%"
                    value={m.percentage}
                    onChange={(e) => updateMilestone(i, 'percentage', e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    disabled={milestones.length <= 2}
                    onClick={() => removeMilestone(i)}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting || totalPct !== 100}>
            {submitting ? <span className="spinner" /> : 'Deploy Campaign On-Chain'}
          </button>
        </form>
      </WalletGate>
    </div>
  );
}
