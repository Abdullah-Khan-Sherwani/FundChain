import { createContext, useCallback, useContext, useState } from 'react';
import { getExplorerTxUrl } from '../lib/network';
import { shortHash } from '../lib/format';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(({ type = 'info', title, message, txHash, chainId }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message, txHash, chainId }]);
    setTimeout(() => dismiss(id), 6500);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="toast-stack" aria-live="polite">
        {toasts.map((t) => {
          const explorer = t.txHash ? getExplorerTxUrl(t.chainId, t.txHash) : null;
          return (
            <div key={t.id} className={`toast ${t.type}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>{t.title}</strong>
                <button
                  onClick={() => dismiss(t.id)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                  }}
                >
                  ✕
                </button>
              </div>
              {t.message && (
                <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  {t.message}
                </p>
              )}
              {t.txHash && (
                <div style={{ marginTop: '0.35rem', fontSize: '0.78rem' }} className="mono">
                  {explorer ? (
                    <a
                      href={explorer}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: '#a5b4fc', textDecoration: 'underline' }}
                    >
                      Tx: {shortHash(t.txHash)} ↗
                    </a>
                  ) : (
                    <span style={{ color: '#a5b4fc' }}>Tx: {shortHash(t.txHash)}</span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
