import { useState, type FormEvent } from "react";
import { isAddress } from "ethers";
import { TxStatusBanner } from "../components/TxStatusBanner";
import { campaignContract, loadDetail } from "../lib/campaigns";
import {
  formatAmount,
  formatDate,
  parseAmount,
  progressPercent,
  shortAddress,
  timeLeft,
} from "../lib/format";
import {
  CampaignState,
  campaignStateLabel,
  pendingMilestone,
  votableMilestone,
  withdrawableMilestone,
  type Milestone,
} from "../lib/types";
import { useAsync } from "../lib/useAsync";
import { useTx } from "../lib/useTx";
import { useWallet } from "../wallet/WalletProvider";

interface CampaignDetailPageProps {
  address: string;
}

function milestoneStatus(milestone: Milestone): string {
  if (milestone.withdrawn) return "Withdrawn";
  if (milestone.approved) return "Approved (Ready to Withdraw)";
  if (milestone.votingDeadline > 0) {
    const open = milestone.votingDeadline > Math.floor(Date.now() / 1000);
    return open ? "Voting Open" : "Voting Ended (Pending Finalize)";
  }
  return "Pending Proof";
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export function CampaignDetailPage({ address }: CampaignDetailPageProps) {
  const wallet = useWallet();
  const runner = wallet.signer ?? wallet.provider;

  const approveTx = useTx();
  const actionTx = useTx();

  const [pledgeInput, setPledgeInput] = useState("");
  const [pledgeError, setPledgeError] = useState<string | null>(null);
  const [proofInput, setProofInput] = useState("");
  const [proofError, setProofError] = useState<string | null>(null);

  const validAddress = isAddress(address);

  const { data, loading, error, reload } = useAsync(async () => {
    if (!runner || !validAddress) return null;
    const detail = await loadDetail(address, runner, wallet.account);
    let allowance = 0n;
    if (wallet.token && wallet.account) {
      allowance = BigInt(await wallet.token.allowance(wallet.account, address));
    }
    return { detail, allowance };
  }, [address, validAddress, runner, wallet.account, wallet.token]);

  if (!validAddress) {
    return (
      <section className="card">
        <h2>Invalid Campaign Address</h2>
        <p className="muted">
          <code>{address}</code> is not a valid Ethereum address.
        </p>
        <a href="#/" className="btn btn-secondary btn-sm">
          ← Back to Campaigns
        </a>
      </section>
    );
  }

  if (!runner) {
    return (
      <section className="card">
        <h2>Connect MetaMask</h2>
        <p className="muted">Connect MetaMask to view campaign details.</p>
      </section>
    );
  }

  if (loading) return <p className="muted">Loading campaign…</p>;
  if (error) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const { detail, allowance } = data;
  const pct = progressPercent(detail.totalPledged, detail.goal);
  const stateName = campaignStateLabel(detail.state);
  const isCreator =
    Boolean(wallet.account) && detail.creator.toLowerCase() === wallet.account!.toLowerCase();
  const isContributor = detail.pledge > 0n;

  const activeVote = votableMilestone(detail.milestones);
  const readyWithdraw = withdrawableMilestone(detail.milestones);
  const nextPending = pendingMilestone(detail.milestones);
  const canSubmitProof =
    detail.state === CampaignState.Active &&
    isCreator &&
    nextPending !== null &&
    activeVote === null &&
    readyWithdraw === null;

  const parsedPledge = parseAmount(pledgeInput, wallet.tokenDecimals);
  const hasSufficientAllowance = parsedPledge !== null && allowance >= parsedPledge;

  const refreshAll = async () => {
    reload();
    await wallet.refreshBalance();
  };

  const handleApprove = async () => {
    setPledgeError(null);
    if (!wallet.token || !wallet.signer) {
      setPledgeError("Connect MetaMask and configure the FUSD token address first.");
      return;
    }
    if (!parsedPledge) {
      setPledgeError(`Enter a positive ${wallet.tokenSymbol} amount.`);
      return;
    }
    const receipt = await approveTx.run(() => wallet.token!.approve(address, parsedPledge));
    if (receipt) reload();
  };

  const handlePledge = async (event: FormEvent) => {
    event.preventDefault();
    setPledgeError(null);
    if (!wallet.signer) {
      setPledgeError("Connect MetaMask first.");
      return;
    }
    if (!parsedPledge) {
      setPledgeError(`Enter a positive ${wallet.tokenSymbol} amount.`);
      return;
    }
    if (!hasSufficientAllowance) {
      setPledgeError(`Approve at least ${pledgeInput} ${wallet.tokenSymbol} in Step 1 first.`);
      return;
    }
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.pledge(parsedPledge));
    if (receipt) {
      setPledgeInput("");
      await refreshAll();
    }
  };

  const handleVote = async (approve: boolean) => {
    if (!wallet.signer) return;
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.vote(approve));
    if (receipt) reload();
  };

  const handleFinalize = async () => {
    if (!wallet.signer) return;
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.finalizeMilestone());
    if (receipt) reload();
  };

  const handleSubmitProof = async (event: FormEvent) => {
    event.preventDefault();
    setProofError(null);
    if (!wallet.signer) return;
    const trimmed = proofInput.trim();
    if (!trimmed) {
      setProofError("Enter a proof URL or IPFS/content hash.");
      return;
    }
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.submitMilestone(trimmed));
    if (receipt) {
      setProofInput("");
      reload();
    }
  };

  const handleWithdraw = async () => {
    if (!wallet.signer) return;
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.withdrawMilestone());
    if (receipt) await refreshAll();
  };

  const handleRefund = async () => {
    if (!wallet.signer) return;
    const contract = campaignContract(address, wallet.signer);
    const receipt = await actionTx.run(() => contract.claimRefund());
    if (receipt) await refreshAll();
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const voteWindowOpen = activeVote ? activeVote.votingDeadline > nowSec : false;

  return (
    <section className="detail-stack">
      <div className="page-header">
        <div>
          <a href="#/" className="muted">
            ← Back to Campaigns
          </a>
          <div className="title-row">
            <h1>{detail.title}</h1>
            <span className={`badge badge-${stateName.toLowerCase()}`}>{stateName}</span>
          </div>
          <p className="muted">
            Contract: <code>{detail.address}</code> · Creator: <code>{shortAddress(detail.creator)}</code>
            {isCreator && " (You)"}
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
          Refresh
        </button>
      </div>

      <div className="card">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="stats-grid">
          <div>
            <div className="stat-label">Total Pledged</div>
            <div className="stat-value">
              {formatAmount(detail.totalPledged, wallet.tokenDecimals)} {wallet.tokenSymbol}
            </div>
          </div>
          <div>
            <div className="stat-label">Funding Goal</div>
            <div className="stat-value">
              {formatAmount(detail.goal, wallet.tokenDecimals)} {wallet.tokenSymbol}
            </div>
          </div>
          <div>
            <div className="stat-label">Deadline</div>
            <div className="stat-value">
              {timeLeft(detail.deadline)} ({formatDate(detail.deadline)})
            </div>
          </div>
          <div>
            <div className="stat-label">Your Pledge</div>
            <div className="stat-value">
              {formatAmount(detail.pledge, wallet.tokenDecimals)} {wallet.tokenSymbol}
            </div>
          </div>
        </div>
      </div>

      <TxStatusBanner tx={approveTx.state} label="Approve FUSD" onDismiss={approveTx.reset} />
      <TxStatusBanner tx={actionTx.state} label="Campaign Action" onDismiss={actionTx.reset} />

      {detail.state === CampaignState.Funding && (
        <div className="card">
          <h2>Pledge {wallet.tokenSymbol}</h2>
          <p className="muted">
            Pledging uses a two-step ERC-20 flow: first approve this campaign contract to spend your{" "}
            {wallet.tokenSymbol}, then confirm your pledge. Current allowance:{" "}
            <strong>
              {formatAmount(allowance, wallet.tokenDecimals)} {wallet.tokenSymbol}
            </strong>
            .
          </p>

          <form className="pledge-form" onSubmit={handlePledge}>
            <input
              type="text"
              inputMode="decimal"
              value={pledgeInput}
              onChange={(e) => setPledgeInput(e.target.value)}
              placeholder={`Amount in ${wallet.tokenSymbol}`}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleApprove}
              disabled={!wallet.signer || !wallet.token || approveTx.state.status === "pending"}
            >
              {approveTx.state.status === "pending"
                ? "Approving…"
                : `1. Approve ${wallet.tokenSymbol}`}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!wallet.signer || actionTx.state.status === "pending"}
            >
              {actionTx.state.status === "pending"
                ? "Pledging…"
                : `2. Pledge ${wallet.tokenSymbol}`}
            </button>
          </form>

          {pledgeError && <div className="alert alert-error">{pledgeError}</div>}
        </div>
      )}

      {detail.state === CampaignState.Active && activeVote && (
        <div className="card">
          <h2>Vote on Milestone #{activeVote.index + 1}</h2>
          <p>{activeVote.description}</p>
          <p className="muted">
            Proof:{" "}
            {isHttpUrl(activeVote.proof) ? (
              <a href={activeVote.proof} target="_blank" rel="noreferrer">
                {activeVote.proof}
              </a>
            ) : (
              <code>{activeVote.proof || "—"}</code>
            )}
          </p>
          <div className="stats-grid">
            <div>
              <div className="stat-label">Votes For</div>
              <div className="stat-value">
                {formatAmount(activeVote.votesFor, wallet.tokenDecimals)} {wallet.tokenSymbol}
              </div>
            </div>
            <div>
              <div className="stat-label">Votes Against</div>
              <div className="stat-value">
                {formatAmount(activeVote.votesAgainst, wallet.tokenDecimals)} {wallet.tokenSymbol}
              </div>
            </div>
            <div>
              <div className="stat-label">Voting Window</div>
              <div className="stat-value">
                {timeLeft(activeVote.votingDeadline)} ({formatDate(activeVote.votingDeadline)})
                {activeVote.extended && " · Extended once"}
              </div>
            </div>
          </div>

          <div className="form-actions">
            {isContributor ? (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleVote(true)}
                  disabled={!wallet.signer || !voteWindowOpen || actionTx.state.status === "pending"}
                >
                  Approve Milestone
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => handleVote(false)}
                  disabled={!wallet.signer || !voteWindowOpen || actionTx.state.status === "pending"}
                >
                  Reject Milestone
                </button>
              </>
            ) : (
              <span className="muted">Only contributors with a pledge can vote.</span>
            )}

            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleFinalize}
              disabled={!wallet.signer || voteWindowOpen || actionTx.state.status === "pending"}
              title={
                voteWindowOpen
                  ? "Available after the voting window ends"
                  : "Finalize vote or extend once if quorum was not reached"
              }
            >
              Finalize / Extend Milestone
            </button>
          </div>
        </div>
      )}

      {isCreator && (canSubmitProof || readyWithdraw) && (
        <div className="card">
          <h2>Creator Actions</h2>

          {canSubmitProof && nextPending && (
            <form className="form-stack" onSubmit={handleSubmitProof}>
              <p className="muted">
                Submit proof for Milestone #{nextPending.index + 1}:{" "}
                <strong>{nextPending.description}</strong> ({nextPending.percentage}%)
              </p>
              <div className="pledge-form">
                <input
                  type="text"
                  value={proofInput}
                  onChange={(e) => setProofInput(e.target.value)}
                  placeholder="https://... or ipfs://..."
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={actionTx.state.status === "pending"}
                >
                  Submit Milestone Proof
                </button>
              </div>
              {proofError && <div className="alert alert-error">{proofError}</div>}
            </form>
          )}

          {readyWithdraw && (
            <div className="form-actions">
              <span>
                Milestone #{readyWithdraw.index + 1} ({readyWithdraw.percentage}%) is approved.
              </span>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleWithdraw}
                disabled={actionTx.state.status === "pending"}
              >
                Withdraw Milestone Funds
              </button>
            </div>
          )}
        </div>
      )}

      {(detail.state === CampaignState.Failed || detail.state === CampaignState.Cancelled) &&
        isContributor && (
          <div className="card">
            <h2>Refunds</h2>
            {detail.refundClaimed ? (
              <p className="muted">You have already claimed your refund for this campaign.</p>
            ) : (
              <div className="form-actions">
                <span>
                  This campaign is <strong>{stateName}</strong>. Claim your proportional refund.
                </span>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleRefund}
                  disabled={!wallet.signer || actionTx.state.status === "pending"}
                >
                  Claim Refund
                </button>
              </div>
            )}
          </div>
        )}

      <div className="card">
        <h2>Milestones ({detail.milestones.length})</h2>
        <div className="milestone-list">
          {detail.milestones.map((milestone) => (
            <div className="milestone-item" key={milestone.index}>
              <div className="card-header">
                <strong>
                  #{milestone.index + 1} · {milestone.description} ({milestone.percentage}%)
                </strong>
                <span className="pill">{milestoneStatus(milestone)}</span>
              </div>
              {milestone.proof && (
                <div className="muted">
                  Proof:{" "}
                  {isHttpUrl(milestone.proof) ? (
                    <a href={milestone.proof} target="_blank" rel="noreferrer">
                      {milestone.proof}
                    </a>
                  ) : (
                    <code>{milestone.proof}</code>
                  )}
                </div>
              )}
              {milestone.votingDeadline > 0 && (
                <div className="muted">
                  For: {formatAmount(milestone.votesFor, wallet.tokenDecimals)} {wallet.tokenSymbol}{" "}
                  · Against: {formatAmount(milestone.votesAgainst, wallet.tokenDecimals)}{" "}
                  {wallet.tokenSymbol} · Deadline: {formatDate(milestone.votingDeadline)}
                  {milestone.extended ? " (Extended)" : ""}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
