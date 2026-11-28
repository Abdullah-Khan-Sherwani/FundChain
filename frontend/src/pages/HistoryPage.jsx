import { useEffect, useState } from 'react';
import { WalletGate } from '../components/WalletGate';
import { useConfig } from '../contracts/config';
import { fetchAllCampaigns, fetchTransactionHistory } from '../lib/campaigns';
import { formatDateTime, formatToken, shortAddress, shortHash } from '../lib/format';
import { getExplorerTxUrl } from '../lib/network';
import { navigate } from '../lib/router';
import { useWallet } from '../wallet/WalletProvider';

export function HistoryPage({ onOpenSettings }) {
  const { factoryAddress, isConfigured } = useConfig();
  const { provider, account, chainId, tokenSymbol, tokenDecimals } = useWallet();

  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!provider || !isConfigured) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const list = await fetchAllCampaigns(factoryAddress, provider, account);
        const logs = await fetchTransactionHistory(factoryAddress, list, provider);
        setEvents(logs);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [provider, factoryAddress, isConfigured, account]);

  return (
    <div className="container page-shell">
      <div className="page-header">
        <div>
          <h1 className="page-title">On-Chain Transaction History</h1>
          <p className="page-subtitle">Live event log queried from CampaignFactory and Campaign contracts</p>
        </div>
      </div>

      <WalletGate onOpenSettings={onOpenSettings} requireWallet={false}>
        {loading ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <span className="spinner" />
          </div>
        ) : events.length === 0 ? (
          <div className="card" style={{ color: 'var(--text-muted)' }}>
            No on-chain events recorded yet.
          </div>
        ) : (
          <div className="card table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Campaign</th>
                  <th>Actor</th>
                  <th>Amount</th>
                  <th>Block / Time</th>
                  <th>Tx Hash</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => {
                  const explorer = getExplorerTxUrl(chainId, ev.txHash);
                  return (
                    <tr key={ev.id}>
                      <td>
                        <span className="badge badge-active">{ev.type}</span>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                          {ev.detail}
                        </div>
                      </td>
                      <td>
                        <button
                          onClick={() => navigate(`/campaign/${ev.campaignAddress}`)}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#a5b4fc',
                            cursor: 'pointer',
                            fontWeight: 600,
                            textAlign: 'left',
                          }}
                        >
                          {ev.campaignTitle}
                        </button>
                      </td>
                      <td className="mono" style={{ fontSize: '0.82rem' }}>
                        {ev.actor ? shortAddress(ev.actor) : '—'}
                      </td>
                      <td>
                        {ev.amount !== null && ev.amount !== undefined
                          ? `${formatToken(ev.amount, tokenDecimals)} ${tokenSymbol}`
                          : '—'}
                      </td>
                      <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        <div>#{ev.blockNumber}</div>
                        <div>{ev.timestamp ? formatDateTime(ev.timestamp) : '—'}</div>
                      </td>
                      <td className="mono" style={{ fontSize: '0.82rem' }}>
                        {explorer ? (
                          <a href={explorer} target="_blank" rel="noreferrer" style={{ color: '#a5b4fc' }}>
                            {shortHash(ev.txHash)} ↗
                          </a>
                        ) : (
                          shortHash(ev.txHash)
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </WalletGate>
    </div>
  );
}
