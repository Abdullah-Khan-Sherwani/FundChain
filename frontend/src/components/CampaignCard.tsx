import { formatAmount, progressPercent, shortAddress, timeLeft } from "../lib/format";
import { campaignStateLabel, type CampaignSummary } from "../lib/types";
import { useWallet } from "../wallet/WalletProvider";

interface CampaignCardProps {
  campaign: CampaignSummary;
}

export function CampaignCard({ campaign }: CampaignCardProps) {
  const { tokenSymbol, tokenDecimals } = useWallet();
  const pct = progressPercent(campaign.totalPledged, campaign.goal);
  const stateName = campaignStateLabel(campaign.state);

  return (
    <article className="card campaign-card">
      <div className="card-header">
        <h3 className="card-title">
          <a href={`#/campaign/${campaign.address}`}>{campaign.title}</a>
        </h3>
        <span className={`badge badge-${stateName.toLowerCase()}`}>{stateName}</span>
      </div>

      <div className="progress-track" aria-label="Funding progress">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>

      <div className="campaign-stats">
        <span>
          <strong>{formatAmount(campaign.totalPledged, tokenDecimals)}</strong> /{" "}
          {formatAmount(campaign.goal, tokenDecimals)} {tokenSymbol} ({pct.toFixed(1)}%)
        </span>
        <span className="muted">{timeLeft(campaign.deadline)}</span>
      </div>

      <div className="card-footer">
        <span className="muted">Creator: {shortAddress(campaign.creator)}</span>
        <a className="btn btn-secondary btn-sm" href={`#/campaign/${campaign.address}`}>
          View Details
        </a>
      </div>
    </article>
  );
}
