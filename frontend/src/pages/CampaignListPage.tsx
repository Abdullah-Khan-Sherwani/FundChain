import { useState } from "react";
import { CampaignCard } from "../components/CampaignCard";
import { useConfig } from "../contracts/config";
import { useFactory } from "../contracts/useFactory";
import { loadSummaries } from "../lib/campaigns";
import { campaignStateLabel } from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useWallet } from "../wallet/WalletProvider";

export function CampaignListPage() {
  const wallet = useWallet();
  const { config } = useConfig();
  const factory = useFactory();
  const [filter, setFilter] = useState<string>("All");

  const runner = wallet.signer ?? wallet.provider;

  const { data: campaigns, loading, error, reload } = useAsync(async () => {
    if (!factory || !runner) return [];
    const addresses = (await factory.getCampaigns()) as string[];
    const summaries = await loadSummaries(addresses, runner);
    return [...summaries].reverse();
  }, [factory, runner]);

  if (!wallet.provider) {
    return (
      <section className="card">
        <h2>Connect Your Wallet</h2>
        <p className="muted">
          MetaMask is required to read campaigns directly from the blockchain. Click{" "}
          <strong>Connect MetaMask</strong> in the header to get started.
        </p>
      </section>
    );
  }

  if (!factory) {
    return (
      <section className="card">
        <h2>Factory Address Not Configured</h2>
        <p className="muted">
          Set <code>VITE_FACTORY_ADDRESS</code> in <code>.env</code> or click{" "}
          <strong>Settings</strong> in the header to paste the deployed{" "}
          <code>CampaignFactory</code> address ({config.factoryAddress || "currently empty"}).
        </p>
      </section>
    );
  }

  const list = campaigns ?? [];
  const filtered =
    filter === "All"
      ? list
      : list.filter((campaign) => campaignStateLabel(campaign.state) === filter);

  return (
    <section>
      <div className="page-header">
        <div>
          <h1>Campaigns</h1>
          <p className="muted">Browse decentralized crowdfunding campaigns on FundChain.</p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
            Refresh
          </button>
          <a href="#/create" className="btn btn-primary btn-sm">
            + Create Campaign
          </a>
        </div>
      </div>

      <div className="filter-bar" role="tablist" aria-label="Filter campaigns by state">
        {["All", "Funding", "Active", "Completed", "Failed", "Cancelled"].map((label) => (
          <button
            key={label}
            type="button"
            className={`filter-chip ${filter === label ? "active" : ""}`}
            onClick={() => setFilter(label)}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && <p className="muted">Loading campaigns…</p>}
      {error && <div className="alert alert-error">{error}</div>}

      {!loading && !error && filtered.length === 0 && (
        <div className="card">
          <p className="muted">
            {list.length === 0
              ? "No campaigns have been created yet."
              : `No campaigns in "${filter}" state.`}
          </p>
        </div>
      )}

      <div className="campaign-grid">
        {filtered.map((campaign) => (
          <CampaignCard key={campaign.address} campaign={campaign} />
        ))}
      </div>
    </section>
  );
}
