import { CampaignCard } from "../components/CampaignCard";
import { useFactory } from "../contracts/useFactory";
import { loadSummaries } from "../lib/campaigns";
import { useAsync } from "../lib/useAsync";
import { useWallet } from "../wallet/WalletProvider";

export function CreatorDashboardPage() {
  const wallet = useWallet();
  const factory = useFactory();
  const runner = wallet.signer ?? wallet.provider;

  const { data: myCampaigns, loading, error, reload } = useAsync(async () => {
    if (!factory || !runner || !wallet.account) return [];
    const addresses = (await factory.getCampaigns()) as string[];
    const summaries = await loadSummaries(addresses, runner);
    const owner = wallet.account.toLowerCase();
    return summaries.filter((c) => c.creator.toLowerCase() === owner).reverse();
  }, [factory, runner, wallet.account]);

  if (!wallet.account) {
    return (
      <section className="card">
        <h2>Creator Dashboard</h2>
        <p className="muted">Connect your MetaMask wallet to manage campaigns you created.</p>
      </section>
    );
  }

  if (!factory) {
    return (
      <section className="card">
        <h2>Creator Dashboard</h2>
        <p className="muted">Configure the CampaignFactory address in Settings first.</p>
      </section>
    );
  }

  const list = myCampaigns ?? [];

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Creator Dashboard</h1>
          <p className="muted">
            Campaigns created by your connected wallet. Open any campaign to submit milestone proofs
            or withdraw approved funds.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
            Refresh
          </button>
          <a href="#/create" className="btn btn-primary btn-sm">
            + New Campaign
          </a>
        </div>
      </div>

      {loading && <p className="muted">Loading your campaigns…</p>}
      {error && <div className="alert alert-error">{error}</div>}

      {!loading && !error && list.length === 0 && (
        <div className="card">
          <p className="muted">You have not created any campaigns with this wallet yet.</p>
        </div>
      )}

      <div className="campaign-grid">
        {list.map((campaign) => (
          <CampaignCard key={campaign.address} campaign={campaign} />
        ))}
      </div>
    </section>
  );
}
