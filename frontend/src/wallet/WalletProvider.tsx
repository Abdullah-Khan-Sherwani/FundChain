import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  BrowserProvider,
  Contract,
  isAddress,
  type Eip1193Provider,
  type JsonRpcSigner,
} from "ethers";
import { MOCK_STABLECOIN_ABI } from "../contracts/abis";
import { useConfig } from "../contracts/config";
import { decodeError } from "../lib/errors";

declare global {
  interface Window {
    ethereum?: Eip1193Provider & {
      on?: (event: string, listener: (...args: unknown[]) => void) => void;
      removeListener?: (event: string, listener: (...args: unknown[]) => void) => void;
    };
  }
}

interface WalletContextValue {
  account: string | null;
  chainId: number | null;
  provider: BrowserProvider | null;
  signer: JsonRpcSigner | null;
  token: Contract | null;
  tokenSymbol: string;
  tokenDecimals: number;
  balance: bigint | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  refreshBalance: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const { config } = useConfig();

  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [signer, setSigner] = useState<JsonRpcSigner | null>(null);
  const [account, setAccount] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tokenSymbol, setTokenSymbol] = useState("FUSD");
  const [tokenDecimals, setTokenDecimals] = useState(18);
  const [balance, setBalance] = useState<bigint | null>(null);

  const sync = useCallback(async () => {
    if (!window.ethereum) {
      setProvider(null);
      setSigner(null);
      setAccount(null);
      setChainId(null);
      return;
    }

    const browserProvider = new BrowserProvider(window.ethereum);
    const accounts = (await browserProvider.send("eth_accounts", [])) as string[];
    const network = await browserProvider.getNetwork();

    setProvider(browserProvider);
    setChainId(Number(network.chainId));

    if (accounts.length > 0) {
      setAccount(accounts[0]);
      setSigner(await browserProvider.getSigner(accounts[0]));
    } else {
      setAccount(null);
      setSigner(null);
    }
  }, []);

  useEffect(() => {
    void sync();
    const ethereum = window.ethereum;
    if (!ethereum?.on) return;

    const handleChange = () => {
      void sync();
    };
    ethereum.on("accountsChanged", handleChange);
    ethereum.on("chainChanged", handleChange);

    return () => {
      ethereum.removeListener?.("accountsChanged", handleChange);
      ethereum.removeListener?.("chainChanged", handleChange);
    };
  }, [sync]);

  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setError("MetaMask was not detected. Install it from metamask.io and reload the page.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      await window.ethereum.request({ method: "eth_requestAccounts" });
      await sync();
    } catch (reason) {
      setError(decodeError(reason));
    } finally {
      setConnecting(false);
    }
  }, [sync]);

  const runner = signer ?? provider;
  const token = useMemo(() => {
    if (!runner || !isAddress(config.tokenAddress)) return null;
    return new Contract(config.tokenAddress, MOCK_STABLECOIN_ABI, runner);
  }, [runner, config.tokenAddress]);

  useEffect(() => {
    if (!token) {
      setTokenSymbol("FUSD");
      setTokenDecimals(18);
      return;
    }
    let cancelled = false;
    Promise.all([token.symbol(), token.decimals()])
      .then(([symbol, decimals]) => {
        if (cancelled) return;
        setTokenSymbol(String(symbol));
        setTokenDecimals(Number(decimals));
      })
      .catch(() => {
        if (cancelled) return;
        setTokenSymbol("FUSD");
        setTokenDecimals(18);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const refreshBalance = useCallback(async () => {
    if (!token || !account) {
      setBalance(null);
      return;
    }
    try {
      setBalance(await token.balanceOf(account));
    } catch {
      setBalance(null);
    }
  }, [token, account]);

  useEffect(() => {
    void refreshBalance();
  }, [refreshBalance]);

  const value = useMemo<WalletContextValue>(
    () => ({
      account,
      chainId,
      provider,
      signer,
      token,
      tokenSymbol,
      tokenDecimals,
      balance,
      connecting,
      error,
      connect,
      refreshBalance,
    }),
    [
      account,
      chainId,
      provider,
      signer,
      token,
      tokenSymbol,
      tokenDecimals,
      balance,
      connecting,
      error,
      connect,
      refreshBalance,
    ],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
