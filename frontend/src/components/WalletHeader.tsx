import { useState, type FormEvent } from "react";
import { isAddress } from "ethers";
import { useConfig } from "../contracts/config";
import { formatAmount, shortAddress } from "../lib/format";
import { chainName } from "../lib/network";
import { useTx } from "../lib/useTx";
import { useWallet } from "../wallet/WalletProvider";
import { TxStatusBanner } from "./TxStatusBanner";

interface WalletHeaderProps {
  currentPath: string;
}

export function WalletHeader({ currentPath }: WalletHeaderProps) {
  const { config, saveConfig } = useConfig();
  const wallet = useWallet();
  const faucetTx = useTx();

  const [showSettings, setShowSettings] = useState(false);
  const [factoryInput, setFactoryInput] = useState(config.factoryAddress);
  const [tokenInput, setTokenInput] = useState(config.tokenAddress);
  const [settingsNote, setSettingsNote] = useState<string | null>(null);

  const handleFaucet = async () => {
    if (!wallet.token || !wallet.signer) return;
    const receipt = await faucetTx.run(() => wallet.token!.faucet());
    if (receipt) {
      await wallet.refreshBalance();
    }
  };

  const handleSaveSettings = (event: FormEvent) => {
    event.preventDefault();
    const factory = factoryInput.trim();
    const token = tokenInput.trim();
    if (factory && !isAddress(factory)) {
      setSettingsNote("Factory address is not a valid Ethereum address.");
      return;
    }
    if (token && !isAddress(token)) {
      setSettingsNote("Token address is not a valid Ethereum address.");
      return;
    }
    saveConfig({ factoryAddress: factory, tokenAddress: token });
    setSettingsNote("Saved contract addresses.");
  };

  const toggleSettings = () => {
    setFactoryInput(config.factoryAddress);
    setTokenInput(config.tokenAddress);
    setSettingsNote(null);
    setShowSettings((prev) => !prev);
  };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <div className="header-left">
          <a href="#/" className="brand">
            FundChain
          </a>
          <nav className="nav-links" aria-label="Main navigation">
            <a href="#/" className={currentPath === "/" ? "active" : ""}>
              Campaigns
            </a>
            <a href="#/create" className={currentPath === "/create" ? "active" : ""}>
              Create Campaign
            </a>
            <a href="#/creator" className={currentPath === "/creator" ? "active" : ""}>
              Creator Dashboard
            </a>
          </nav>
        </div>

        <div className="header-right">
          <span className="pill">{chainName(wallet.chainId)}</span>

          {wallet.account && wallet.balance !== null && (
            <span className="pill">
              {formatAmount(wallet.balance, wallet.tokenDecimals)} {wallet.tokenSymbol}
            </span>
          )}

          {wallet.account && wallet.token && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleFaucet}
              disabled={faucetTx.state.status === "pending"}
            >
              {faucetTx.state.status === "pending"
                ? "Minting…"
                : `Mint Test ${wallet.tokenSymbol} (Faucet)`}
            </button>
          )}

          {wallet.account ? (
            <span className="pill pill-account" title={wallet.account}>
              {shortAddress(wallet.account)}
            </span>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={wallet.connect}
              disabled={wallet.connecting}
            >
              {wallet.connecting ? "Connecting…" : "Connect MetaMask"}
            </button>
          )}

          <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSettings}>
            Settings
          </button>
        </div>
      </div>

      {wallet.error && (
        <div className="container">
          <div className="alert alert-error">{wallet.error}</div>
        </div>
      )}

      {faucetTx.state.status !== "idle" && (
        <div className="container">
          <TxStatusBanner tx={faucetTx.state} label="Faucet" onDismiss={faucetTx.reset} />
        </div>
      )}

      {showSettings && (
        <div className="container">
          <form className="card settings-panel" onSubmit={handleSaveSettings}>
            <h3>Contract Addresses</h3>
            <p className="muted">
              Defaults come from <code>VITE_FACTORY_ADDRESS</code> and{" "}
              <code>VITE_TOKEN_ADDRESS</code>. Override them here at runtime without rebuilding.
            </p>
            <div className="form-grid">
              <label>
                <span>CampaignFactory Address</span>
                <input
                  type="text"
                  value={factoryInput}
                  onChange={(e) => setFactoryInput(e.target.value)}
                  placeholder="0x..."
                />
              </label>
              <label>
                <span>MockStablecoin (FUSD) Address</span>
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="0x..."
                />
              </label>
            </div>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary btn-sm">
                Save Addresses
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSettings(false)}
              >
                Close
              </button>
              {settingsNote && <span className="muted">{settingsNote}</span>}
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
