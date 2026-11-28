import { useConfig } from '../contracts/config';
import { getNetworkInfo } from '../lib/network';
import { useWallet } from '../wallet/WalletProvider';

export function WalletGate({ onOpenSettings, requireWallet = true, children }) {
  const { isConfigured, targetChainId } = useConfig();
  const { account, chainId, hasMetaMask, isConnecting, connect, switchNetwork } = useWallet();

  const net = getNetworkInfo(chainId);
  const targetNet = getNetworkInfo(targetChainId);
  const wrongNetwork = account && chainId && Number(chainId) !== Number(targetChainId);

  if (!isConfigured) {
    return (
      <div className="card" style={{ maxWidth: '620px', margin: '2rem auto', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.3rem', marginBottom: '0.5rem' }}>Contract Addresses Not Configured</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.25rem', fontSize: '0.92rem' }}>
          Set <span className="mono">VITE_FACTORY_ADDRESS</span> and <span className="mono">VITE_TOKEN_ADDRESS</span>{' '}
          in <span className="mono">.env</span>, or paste them now in Settings.
        </p>
        <button className="btn btn-primary" onClick={onOpenSettings}>
          Open Protocol Settings
        </button>
      </div>
    );
  }

  if (requireWallet && !account) {
    return (
      <div className="card" style={{ maxWidth: '560px', margin: '2rem auto', textAlign: 'center' }}>
        <h2 style={{ fontSize: '1.35rem', marginBottom: '0.5rem' }}>Connect Your Wallet</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '1.35rem', fontSize: '0.92rem' }}>
          {hasMetaMask
            ? 'Connect MetaMask to interact with FundChain smart contracts on-chain.'
            : 'MetaMask is required to sign transactions and read your on-chain state.'}
        </p>
        {hasMetaMask ? (
          <button className="btn btn-primary" onClick={connect} disabled={isConnecting}>
            {isConnecting ? <span className="spinner" /> : 'Connect MetaMask'}
          </button>
        ) : (
          <a
            className="btn btn-primary"
            href="https://metamask.io/download/"
            target="_blank"
            rel="noreferrer"
          >
            Install MetaMask ↗
          </a>
        )}
      </div>
    );
  }

  return (
    <>
      {wrongNetwork && (
        <div
          className="alert alert-warning"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            marginBottom: '1.25rem',
          }}
        >
          <span>
            Connected to <strong>{net.name}</strong>. Switch to <strong>{targetNet.name}</strong> ({targetChainId}) to
            match your configured contracts.
          </span>
          <button className="btn btn-secondary btn-sm" onClick={() => switchNetwork(targetChainId)}>
            Switch to {targetNet.shortName}
          </button>
        </div>
      )}
      {children}
    </>
  );
}
