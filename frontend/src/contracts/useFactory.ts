import { useMemo } from "react";
import { Contract, isAddress } from "ethers";
import { CAMPAIGN_FACTORY_ABI } from "./abis";
import { useConfig } from "./config";
import { useWallet } from "../wallet/WalletProvider";

export function useFactory(): Contract | null {
  const wallet = useWallet();
  const { config } = useConfig();
  const runner = wallet.signer ?? wallet.provider;

  return useMemo(() => {
    if (!runner || !isAddress(config.factoryAddress)) return null;
    return new Contract(config.factoryAddress, CAMPAIGN_FACTORY_ABI, runner);
  }, [runner, config.factoryAddress]);
}
