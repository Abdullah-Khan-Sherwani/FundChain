import { useState } from 'react';
import { ethers } from 'ethers';
import { useConfig } from '../contracts/config';
import { NETWORKS } from '../lib/network';

export function SettingsModal({ open, onClose }) {
  const { factoryAddress, tokenAddress, targetChainId, saveSettings, resetSettings } = useConfig();

  const [factory, setFactory] = useState(factoryAddress);
  const [token, setToken] = useState(tokenAddress);
  const [chain, setChain] = useState(String(targetChainId));
  const [error, setError] = useState('');

  if (!open) return null;

  function handleSave(e) {
    e.preventDefault();
    setError('');
    if (factory.trim() && !ethers.isAddress(factory.trim())) {
      setError('Invalid CampaignFactory address.');
      return;
    }
    if (token.trim() && !ethers.isAddress(token.trim())) {
      setError('Invalid MockStablecoin (FUSD) address.');
      return;
    }
    saveSettings({
      factoryAddress: factory,
      tokenAddress: token,
      targetChainId: Number(chain),
    });
    onClose();
  }

  function handleReset() {
    resetSettings();
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ fontSize: '1.2rem', fontWeight: 700 }}>Protocol Settings</h2>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <p className="form-hint" style={{ marginBottom: '1rem' }}>
          Paste deployed contract addresses at runtime without rebuilding. Saved in browser localStorage.
        </p>

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label">Target Network</label>
            <select
              className="form-select"
              value={chain}
              onChange={(e) => setChain(e.target.value)}
            >
              {Object.values(NETWORKS).map((net) => (
                <option key={net.chainId} value={net.chainId}>
                  {net.name} (Chain ID: {net.chainId})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">CampaignFactory Address</label>
            <input
              className="form-input mono"
              placeholder="0x..."
              value={factory}
              onChange={(e) => setFactory(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label className="form-label">MockStablecoin (FUSD) Address</label>
            <input
              className="form-input mono"
              placeholder="0x..."
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
          </div>

          {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              Reset to .env
            </button>
            <button type="submit" className="btn btn-primary">
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
