import { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { CAMPAIGN_ABI, MOCK_STABLECOIN_ABI } from '../contracts/abis';
import { useConfig } from '../contracts/config';
import { useToast } from './ToastProvider';
import { parseContractError } from '../lib/errors';
import { formatToken, parseToken, shortHash } from '../lib/format';
import { getExplorerTxUrl } from '../lib/network';
import { useWallet } from '../wallet/WalletProvider';

export function PledgePanel({ campaign, onSuccess }) {
  const { tokenAddress } = useConfig();
  const { provider, signer, account, chainId, tokenBalance, tokenSymbol, tokenDecimals, refreshTokenInfo } =
    useWallet();
  const { showToast } = useToast();

  const [amount, setAmount] = useState('');
  const [allowance, setAllowance] = useState(0n);
  const [approveTx, setApproveTx] = useState('');
  const [pledgeTx, setPledgeTx] = useState('');
  const [busyStep, setBusyStep] = useState('');

  useEffect(() => {
    async function loadAllowance() {
      if (!provider || !account || !ethers.isAddress(tokenAddress) || !campaign?.address) {
        setAllowance(0n);
        return;
      }
      try {
        const token = new ethers.Contract(tokenAddress, MOCK_STABLECOIN_ABI, provider);
        const current = await token.allowance(account, campaign.address);
        setAllowance(current);
      } catch {
        setAllowance(0n);
      }
    }
    loadAllowance();
  }, [provider, account, tokenAddress, campaign?.address]);

  let parsedAmount = 0n;
  let validAmount = false;
  try {
    if (amount && Number(amount) > 0) {
      parsedAmount = parseToken(amount, tokenDecimals);
      validAmount = parsedAmount > 0n;
    }
  } catch {
    validAmount = false;
  }

  const needsApproval = validAmount && allowance < parsedAmount;
  const isFundingOpen = campaign.state === 'Funding' && Date.now() / 1000 <= campaign.deadline;

  async function handleApprove() {
    if (!signer || !validAmount) return;
    setBusyStep('approve');
    try {
      const token = new ethers.Contract(tokenAddress, MOCK_STABLECOIN_ABI, signer);
      const tx = await token.approve(campaign.address, parsedAmount);
      setApproveTx(tx.hash);
      await tx.wait();
      setAllowance(parsedAmount);
      showToast({
        type: 'success',
        title: 'Step 1 Complete: FUSD Approved',
        message: `Approved ${amount} ${tokenSymbol} for this campaign.`,
        txHash: tx.hash,
        chainId,
      });
    } catch (err) {
      showToast({ type: 'error', title: 'Approval Failed', message: parseContractError(err) });
    } finally {
      setBusyStep('');
    }
  }

  async function handlePledge() {
    if (!signer || !validAmount) return;
    setBusyStep('pledge');
    try {
      const contract = new ethers.Contract(campaign.address, CAMPAIGN_ABI, signer);
      const tx = await contract.pledge(parsedAmount);
      setPledgeTx(tx.hash);
      await tx.wait();
      await refreshTokenInfo();
      showToast({
        type: 'success',
        title: 'Step 2 Complete: Pledge Confirmed',
        message: `Pledged ${amount} ${tokenSymbol} to ${campaign.title}.`,
        txHash: tx.hash,
        chainId,
      });
      setAmount('');
      if (onSuccess) onSuccess();
    } catch (err) {
      showToast({ type: 'error', title: 'Pledge Failed', message: parseContractError(err) });
    } finally {
      setBusyStep('');
    }
  }

  return (
    <div className="card">
      <h3 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.35rem' }}>
        2-Step Token Pledging ({tokenSymbol})
      </h3>
      <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginBottom: '1rem' }}>
        ERC-20 pledges require two on-chain transactions: first approve the campaign contract to spend your{' '}
        {tokenSymbol}, then execute the pledge.
      </p>

      {!isFundingOpen && (
        <div className="alert alert-warning" style={{ marginBottom: '1rem' }}>
          Pledging is closed for this campaign (State: <strong>{campaign.state}</strong>).
        </div>
      )}

      <div className="form-group">
        <label className="form-label">
          Pledge Amount ({tokenSymbol}) — Available: {formatToken(tokenBalance, tokenDecimals)} {tokenSymbol}
        </label>
        <input
          type="number"
          min="0"
          step="any"
          className="form-input"
          placeholder="e.g. 250"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={!isFundingOpen || Boolean(busyStep)}
        />
        <span className="form-hint">
          Current allowance for this campaign: {formatToken(allowance, tokenDecimals)} {tokenSymbol}
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.75rem' }}>
        <button
          className="btn btn-secondary"
          disabled={!isFundingOpen || !validAmount || !needsApproval || Boolean(busyStep)}
          onClick={handleApprove}
        >
          {busyStep === 'approve' ? <span className="spinner" /> : `1. Approve ${tokenSymbol}`}
        </button>

        <button
          className="btn btn-primary"
          disabled={!isFundingOpen || !validAmount || needsApproval || Boolean(busyStep)}
          onClick={handlePledge}
        >
          {busyStep === 'pledge' ? <span className="spinner" /> : `2. Pledge ${tokenSymbol}`}
        </button>
      </div>

      {(approveTx || pledgeTx) && (
        <div className="alert alert-info" style={{ marginTop: '1rem', fontSize: '0.82rem' }}>
          {approveTx && (
            <div>
              Step 1 Approve Tx:{' '}
              {getExplorerTxUrl(chainId, approveTx) ? (
                <a href={getExplorerTxUrl(chainId, approveTx)} target="_blank" rel="noreferrer" className="mono">
                  {shortHash(approveTx)} ↗
                </a>
              ) : (
                <span className="mono">{shortHash(approveTx)}</span>
              )}
            </div>
          )}
          {pledgeTx && (
            <div style={{ marginTop: '0.25rem' }}>
              Step 2 Pledge Tx:{' '}
              {getExplorerTxUrl(chainId, pledgeTx) ? (
                <a href={getExplorerTxUrl(chainId, pledgeTx)} target="_blank" rel="noreferrer" className="mono">
                  {shortHash(pledgeTx)} ↗
                </a>
              ) : (
                <span className="mono">{shortHash(pledgeTx)}</span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
