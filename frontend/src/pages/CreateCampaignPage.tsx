import { useState, type FormEvent } from "react";
import { TxStatusBanner } from "../components/TxStatusBanner";
import { useConfig } from "../contracts/config";
import { useFactory } from "../contracts/useFactory";
import { findCreatedCampaign } from "../lib/campaigns";
import { parseAmount } from "../lib/format";
import { useTx } from "../lib/useTx";
import { useWallet } from "../wallet/WalletProvider";

interface MilestoneDraft {
  description: string;
  percentage: string;
}

function defaultDeadlineInput(): string {
  const date = new Date(Date.now() + 7 * 86400 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function CreateCampaignPage() {
  const wallet = useWallet();
  const { config } = useConfig();
  const factory = useFactory();
  const tx = useTx();

  const [title, setTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [deadline, setDeadline] = useState(defaultDeadlineInput);
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([
    { description: "Prototype & initial delivery", percentage: "50" },
    { description: "Final release & documentation", percentage: "50" },
  ]);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdAddress, setCreatedAddress] = useState<string | null>(null);

  const totalPercent = milestones.reduce((sum, item) => sum + (Number(item.percentage) || 0), 0);

  const updateMilestone = (index: number, patch: Partial<MilestoneDraft>) => {
    setMilestones((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const addMilestone = () => {
    if (milestones.length >= 5) return;
    setMilestones((prev) => [...prev, { description: "", percentage: "0" }]);
  };

  const removeMilestone = (index: number) => {
    if (milestones.length <= 2) return;
    setMilestones((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setCreatedAddress(null);

    if (!wallet.signer || !factory) {
      setFormError("Connect MetaMask and configure the Factory address first.");
      return;
    }

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setFormError("Campaign title is required.");
      return;
    }

    const goalWei = parseAmount(goal, wallet.tokenDecimals);
    if (!goalWei) {
      setFormError("Enter a valid positive funding goal.");
      return;
    }

    const deadlineMs = Date.parse(deadline);
    const deadlineSec = Math.floor(deadlineMs / 1000);
    if (!Number.isFinite(deadlineMs) || deadlineSec <= Math.floor(Date.now() / 1000)) {
      setFormError("Deadline must be in the future.");
      return;
    }

    if (milestones.length < 2 || milestones.length > 5) {
      setFormError("Provide between 2 and 5 milestones.");
      return;
    }

    const descriptions: string[] = [];
    const percentages: number[] = [];
    for (const item of milestones) {
      const desc = item.description.trim();
      const pct = Number(item.percentage);
      if (!desc) {
        setFormError("Every milestone needs a description.");
        return;
      }
      if (!Number.isInteger(pct) || pct <= 0 || pct > 100) {
        setFormError("Each milestone percentage must be a whole number between 1 and 100.");
        return;
      }
      descriptions.push(desc);
      percentages.push(pct);
    }

    if (percentages.reduce((a, b) => a + b, 0) !== 100) {
      setFormError("Milestone percentages must sum to 100%.");
      return;
    }

    const receipt = await tx.run(() =>
      factory.createCampaign(trimmedTitle, goalWei, deadlineSec, descriptions, percentages),
    );
    if (receipt) {
      const address = findCreatedCampaign(receipt, config.factoryAddress);
      if (address) setCreatedAddress(address);
    }
  };

  return (
    <section className="narrow">
      <div className="page-header">
        <div>
          <h1>Create Campaign</h1>
          <p className="muted">
            Deploy a new milestone-gated campaign via <code>CampaignFactory</code>.
          </p>
        </div>
        <a href="#/" className="btn btn-secondary btn-sm">
          ← Back to Campaigns
        </a>
      </div>

      <form className="card form-stack" onSubmit={handleSubmit}>
        <label>
          <span>Campaign Title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Open-source hardware wallet"
            required
          />
        </label>

        <div className="form-grid">
          <label>
            <span>Funding Goal ({wallet.tokenSymbol})</span>
            <input
              type="text"
              inputMode="decimal"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="1000"
              required
            />
          </label>

          <label>
            <span>Funding Deadline</span>
            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />
          </label>
        </div>

        <div className="milestones-editor">
          <div className="section-row">
            <h3>Milestones (2–5)</h3>
            <span className={totalPercent === 100 ? "muted" : "text-danger"}>
              Total: {totalPercent}% / 100%
            </span>
          </div>

          {milestones.map((item, index) => (
            <div className="milestone-row" key={index}>
              <input
                type="text"
                value={item.description}
                onChange={(e) => updateMilestone(index, { description: e.target.value })}
                placeholder={`Milestone ${index + 1} description`}
                required
              />
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                className="pct-input"
                value={item.percentage}
                onChange={(e) => updateMilestone(index, { percentage: e.target.value })}
                aria-label={`Milestone ${index + 1} percentage`}
                required
              />
              <span className="pct-suffix">%</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => removeMilestone(index)}
                disabled={milestones.length <= 2}
                title="Remove milestone"
              >
                Remove
              </button>
            </div>
          ))}

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={addMilestone}
            disabled={milestones.length >= 5}
          >
            + Add Milestone
          </button>
        </div>

        {formError && <div className="alert alert-error">{formError}</div>}

        <TxStatusBanner tx={tx.state} label="Create Campaign" onDismiss={tx.reset} />

        {createdAddress && (
          <div className="alert alert-success">
            Campaign deployed at <code>{createdAddress}</code>.{" "}
            <a href={`#/campaign/${createdAddress}`}>Open Campaign →</a>
          </div>
        )}

        <div className="form-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={tx.state.status === "pending" || !wallet.signer || !factory}
          >
            {tx.state.status === "pending" ? "Deploying…" : "Create Campaign"}
          </button>
        </div>
      </form>
    </section>
  );
}
