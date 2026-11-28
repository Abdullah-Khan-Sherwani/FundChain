import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ethers } from 'ethers';
import { MOCK_STABLECOIN_ABI } from '../contracts/abis';
import { useConfig } from '../contracts/config';
import { switchOrAddNetwork } from '../lib/network';
import { parseContractError } from '../lib/errors';

const WalletContext = createContext(null);

export function WalletProvider({ children }) {
  const { tokenAddress, targetChainId } = useConfig();

  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [tokenBalance, setTokenBalance] = useState(0n);
  const [tokenSymbol, setTokenSymbol] = useState('FUSD');
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState('');

  const hasMetaMask = typeof window !== 'undefined' && Boolean(window.ethereum);

  const syncWalletState = useCallback(async (requestAccounts = false) => {
    if (!window.ethereum) return;
    const browserProvider = new ethers.BrowserProvider(window.ethereum);
    const network = await browserProvider.getNetwork();
    const currentChainId = Number(network.chainId);

    const accounts = requestAccounts
      ? await browserProvider.send('eth_requestAccounts', [])
      : await browserProvider.send('eth_accounts', []);

    setProvider(browserProvider);
    setChainId(currentChainId);

    if (accounts.length > 0) {
      const nextSigner = await browserProvider.getSigner();
      setSigner(nextSigner);
      setAccount(accounts[0]);
    } else {
      setSigner(null);
      setAccount(null);
    }
  }, []);

  const refreshTokenInfo = useCallback(async () => {
    if (!provider || !account || !ethers.isAddress(tokenAddress)) {
      setTokenBalance(0n);
      return;
    }
    try {
      const token = new ethers.Contract(tokenAddress, MOCK_STABLECOIN_ABI, provider);
      const [bal, sym, dec] = await Promise.all([
        token.balanceOf(account),
        token.symbol().catch(() => 'FUSD'),
        token.decimals().catch(() => 18),
      ]);
      setTokenBalance(bal);
      setTokenSymbol(sym);
      setTokenDecimals(Number(dec));
    } catch {
      setTokenBalance(0n);
    }
  }, [provider, account, tokenAddress]);

  useEffect(() => {
    if (!hasMetaMask) return;
    syncWalletState(false).catch(() => {});

    const handleAccountsChanged = () => syncWalletState(false).catch(() => {});
    const handleChainChanged = () => syncWalletState(false).catch(() => {});

    window.ethereum.on('accountsChanged', handleAccountsChanged);
    window.ethereum.on('chainChanged', handleChainChanged);
    return () => {
      window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
      window.ethereum.removeListener('chainChanged', handleChainChanged);
    };
  }, [hasMetaMask, syncWalletState]);

  useEffect(() => {
    refreshTokenInfo();
  }, [refreshTokenInfo, chainId]);

  async function connect() {
    setError('');
    if (!hasMetaMask) {
      setError('MetaMask not detected. Please install MetaMask to continue.');
      return;
    }
    setIsConnecting(true);
    try {
      await syncWalletState(true);
    } catch (err) {
      setError(parseContractError(err));
    } finally {
      setIsConnecting(false);
    }
  }

  function disconnect() {
    setAccount(null);
    setSigner(null);
    setTokenBalance(0n);
  }

  async function switchNetwork(nextChainId = targetChainId) {
    setError('');
    try {
      await switchOrAddNetwork(nextChainId);
      await syncWalletState(false);
    } catch (err) {
      setError(parseContractError(err));
      throw err;
    }
  }

  async function claimFaucet() {
    if (!signer || !ethers.isAddress(tokenAddress)) {
      throw new Error('Connect wallet and configure FUSD token address first.');
    }
    const token = new ethers.Contract(tokenAddress, MOCK_STABLECOIN_ABI, signer);
    const tx = await token.faucet();
    const receipt = await tx.wait();
    await refreshTokenInfo();
    return receipt;
  }

  return (
    <WalletContext.Provider
      value={{
        hasMetaMask,
        provider,
        signer,
        account,
        chainId,
        tokenBalance,
        tokenSymbol,
        tokenDecimals,
        isConnecting,
        error,
        connect,
        disconnect,
        switchNetwork,
        refreshTokenInfo,
        claimFaucet,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet() {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
