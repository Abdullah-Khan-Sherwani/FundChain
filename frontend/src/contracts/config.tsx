import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export interface ContractsConfig {
  factoryAddress: string;
  tokenAddress: string;
}

const STORAGE_KEY = "fundchain.contracts";

const envDefaults: ContractsConfig = {
  factoryAddress: (import.meta.env.VITE_FACTORY_ADDRESS ?? "").trim(),
  tokenAddress: (import.meta.env.VITE_TOKEN_ADDRESS ?? "").trim(),
};

function readStored(): Partial<ContractsConfig> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Partial<ContractsConfig>) : {};
  } catch {
    return {};
  }
}

function initialConfig(): ContractsConfig {
  const stored = readStored();
  return {
    factoryAddress: stored.factoryAddress ?? envDefaults.factoryAddress,
    tokenAddress: stored.tokenAddress ?? envDefaults.tokenAddress,
  };
}

interface ConfigContextValue {
  config: ContractsConfig;
  saveConfig: (next: ContractsConfig) => void;
}

const ConfigContext = createContext<ConfigContextValue | null>(null);

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<ContractsConfig>(initialConfig);

  const saveConfig = useCallback((next: ContractsConfig) => {
    const trimmed: ContractsConfig = {
      factoryAddress: next.factoryAddress.trim(),
      tokenAddress: next.tokenAddress.trim(),
    };
    setConfig(trimmed);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Private browsing can block storage; the in-memory value still works.
    }
  }, []);

  const value = useMemo(() => ({ config, saveConfig }), [config, saveConfig]);

  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export function useConfig(): ConfigContextValue {
  const value = useContext(ConfigContext);
  if (!value) throw new Error("useConfig must be used inside ConfigProvider");
  return value;
}
