import { useState } from 'react';
import { useConfig } from '../contracts/config';
import { parseContractError } from '../lib/errors';
import { formatToken, shortAddress } from '../lib/format';
import { getNetworkInfo } from '../lib/network';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';
import { useToast } from './ToastProvider';

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/explore', label: 'Explore' },
  { path: '/create', label: 'Create' },
  { path: '/pledge', label: 'Pledge' },
  { path: '/vote', label: 'Vote' },
  { path: '/creator', label: 'Creator' },
  { path: '/refunds', label: 'Refunds' },
  { path: '/history', label: 'History' },
];

export function Navbar({ pathname, onOpenSettings }) {
  const { targetChainId } = useConfig();
  const {
    account,
    chainId,
    tokenBalance,
    tokenSymbol,
    tokenDecimals,
    isConnecting,
    connect,
    disconnect,
    claimFaucet,
  } = useWallet();
  const { showToast } = useToast();
  const [minting, setMinting] = useState(false);

  const net = getNetworkInfo(chainId);
  const wrongNetwork = account && chainId && Number(chainId) !== Number(targetChainId);

  async function handleFaucet() {
    setMinting(true);
    try {
      const receipt = await claimFaucet();
      showToast({
        type: 'success',
        title: `Minted ${tokenSymbol} from Faucet`,
        message: 'Your test stablecoin balance has been updated.',
        txHash: receipt?.hash,
        chainId,
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Faucet Mint Failed',
        message: parseContractError(err),
      });
    } finally {
      setMinting(false);
    }
  }

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <div className="brand" onClick={() => navigate('/')}>
          <div className="brand-mark">F</div>
          <span>FundChain</span>
        </div>

        <nav className="nav-links">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.path}
              className={`nav-link ${pathname === item.path ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="nav-actions">
          {account && (
            <>
              <button
                className="btn btn-secondary btn-sm"
                onClick={handleFaucet}
                disabled={minting}
                title="Mint test FUSD tokens"
              >
                {minting ? <span className="spinner" /> : `+ ${tokenSymbol} Faucet`}
              </button>
              <div className="wallet-pill">
                <span className={`status-dot ${wrongNetwork ? 'warn' : ''}`} />
                <span style={{ color: 'var(--text-muted)' }}>{net.shortName}</span>
                <span>•</span>
                <strong>
                  {formatToken(tokenBalance, tokenDecimals, 0)} {tokenSymbol}
                </strong>
                <span>•</span>
                <span className="mono">{shortAddress(account)}</span>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={disconnect} title="Disconnect view">
                Disconnect
              </button>
            </>
          )}

          {!account && (
            <button className="btn btn-primary btn-sm" onClick={connect} disabled={isConnecting}>
              {isConnecting ? <span className="spinner" /> : 'Connect MetaMask'}
            </button>
          )}

          <button className="btn btn-secondary btn-sm" onClick={onOpenSettings} title="Contract & Network Settings">
            ⚙
          </button>
        </div>
      </div>
    </header>
  );
}
