import { createContext, useContext, useState } from 'react';
import { ethers } from 'ethers';

const STORAGE_KEY = 'fundchain_v2_settings';

const ENV_DEFAULTS = {
  factoryAddress: (import.meta.env.VITE_FACTORY_ADDRESS || '').trim(),
  tokenAddress: (import.meta.env.VITE_TOKEN_ADDRESS || '').trim(),
  targetChainId: Number(import.meta.env.VITE_CHAIN_ID || 11155111),
};

function loadInitialSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return ENV_DEFAULTS;
    const parsed = JSON.parse(raw);
    return {
      factoryAddress: (parsed.factoryAddress ?? ENV_DEFAULTS.factoryAddress).trim(),
      tokenAddress: (parsed.tokenAddress ?? ENV_DEFAULTS.tokenAddress).trim(),
      targetChainId: Number(parsed.targetChainId || ENV_DEFAULTS.targetChainId),
    };
  } catch {
    return ENV_DEFAULTS;
  }
}

const ConfigContext = createContext(null);

export function ConfigProvider({ children }) {
  const [settings, setSettingsState] = useState(loadInitialSettings);

  function saveSettings(next) {
    const cleaned = {
      factoryAddress: (next.factoryAddress || '').trim(),
      tokenAddress: (next.tokenAddress || '').trim(),
      targetChainId: Number(next.targetChainId || 11155111),
    };
    setSettingsState(cleaned);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  }

  function resetSettings() {
    setSettingsState(ENV_DEFAULTS);
    localStorage.removeItem(STORAGE_KEY);
  }

  const isConfigured =
    ethers.isAddress(settings.factoryAddress) && ethers.isAddress(settings.tokenAddress);

  return (
    <ConfigContext.Provider
      value={{
        ...settings,
        isConfigured,
        saveSettings,
        resetSettings,
      }}
    >
      {children}
    </ConfigContext.Provider>
  );
}

export function useConfig() {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error('useConfig must be used inside ConfigProvider');
  return ctx;
}
