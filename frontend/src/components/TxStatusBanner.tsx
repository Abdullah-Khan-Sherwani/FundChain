import { explorerTxUrl } from "../lib/network";
import { shortAddress } from "../lib/format";
import type { TxState } from "../lib/useTx";
import { useWallet } from "../wallet/WalletProvider";

interface TxStatusBannerProps {
  tx: TxState;
  label?: string;
  onDismiss?: () => void;
}

export function TxStatusBanner({ tx, label, onDismiss }: TxStatusBannerProps) {
  const { chainId } = useWallet();
  if (tx.status === "idle") return null;

  const explorerUrl = tx.hash ? explorerTxUrl(chainId, tx.hash) : null;

  return (
    <div className={`tx-banner tx-${tx.status}`} role="status">
      <div className="tx-banner-content">
        <strong>
          {label ? `${label}: ` : ""}
          {tx.status === "pending" && "Transaction pending…"}
          {tx.status === "confirmed" && "Transaction confirmed"}
          {tx.status === "error" && "Transaction failed"}
        </strong>
        {tx.hash && (
          <span className="tx-hash">
            {" "}
            ({shortAddress(tx.hash)}
            {explorerUrl && (
              <>
                {" "}
                —{" "}
                <a href={explorerUrl} target="_blank" rel="noreferrer">
                  View on Explorer
                </a>
              </>
            )}
            )
          </span>
        )}
        {tx.status === "error" && tx.message && <div className="tx-error-msg">{tx.message}</div>}
      </div>
      {onDismiss && tx.status !== "pending" && (
        <button type="button" className="btn-link" onClick={onDismiss}>
          Dismiss
        </button>
      )}
    </div>
  );
}
