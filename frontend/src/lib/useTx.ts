import { useCallback, useState } from "react";
import type { ContractTransactionResponse, TransactionReceipt } from "ethers";
import { decodeError } from "./errors";

export type TxStatus = "idle" | "pending" | "confirmed" | "error";

export interface TxState {
  status: TxStatus;
  hash?: string;
  message?: string;
}

export function useTx() {
  const [state, setState] = useState<TxState>({ status: "idle" });

  const reset = useCallback(() => setState({ status: "idle" }), []);

  const run = useCallback(
    async (send: () => Promise<ContractTransactionResponse>): Promise<TransactionReceipt | null> => {
      setState({ status: "pending" });
      try {
        const transaction = await send();
        setState({ status: "pending", hash: transaction.hash });
        const receipt = await transaction.wait();
        if (!receipt) throw new Error("Transaction was not mined.");
        setState({ status: "confirmed", hash: transaction.hash });
        return receipt;
      } catch (error) {
        setState({ status: "error", message: decodeError(error) });
        return null;
      }
    },
    [],
  );

  return { state, run, reset };
}
