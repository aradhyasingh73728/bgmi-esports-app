import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  X,
  Trophy,
  Users,
  Lock,
  Ban,
  ArrowUpRight,
  SlidersHorizontal,
  Radio,
} from "lucide-react";
import {
  calculateSoloPrizes,
  groupSoloRankPrizes,
  SOLO_CANCELLED_BADGE,
} from "../utils/soloPrize";
import "./SoloPrizeModal.css";

const buildPresetCounts = (maxSlots) => {
  const cap = Math.max(1, Math.floor(Number(maxSlots) || 50));
  const candidates = [5, 10, 20, 30, cap];
  return Array.from(new Set(candidates.filter((n) => n >= 1 && n <= cap))).sort(
    (a, b) => a - b
  );
};

const SoloPrizeModal = ({
  open,
  onClose,
  tournament,
  tournamentId,
  maxSlots = 50,
  soloState,
  isJoined = false,
  isFull = false,
}) => {
  const safeMax = Math.max(1, Math.floor(Number(maxSlots) || 50));
  const entryFee = Math.max(
    0,
    Number(soloState?.entryFee ?? tournament?.entryFee ?? tournament?.entry_fee ?? 0) || 0
  );
  const liveCount = Math.max(0, Math.floor(Number(soloState?.paidPlayers) || 0));
  const isFrozen = Boolean(soloState?.isFrozen);
  const isCancelled = Boolean(soloState?.isCancelledRefunded);

  const [tab, setTab] = useState("live");
  const [simulatedCount, setSimulatedCount] = useState(() =>
    Math.min(safeMax, Math.max(10, liveCount || 10))
  );

  // Reset modal view each time it opens
  useEffect(() => {
    if (!open) return;
    if (isCancelled || isFrozen) {
      setTab("live");
    } else if (liveCount >= 5) {
      setTab("live");
    } else {
      setTab("live");
    }
    setSimulatedCount(Math.min(safeMax, Math.max(10, liveCount || 10)));
  }, [open, isCancelled, isFrozen, liveCount, safeMax]);

  // Lock body scroll & support Escape key
  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKey = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, onClose]);

  const presets = useMemo(() => buildPresetCounts(safeMax), [safeMax]);

  const simulatedCalc = useMemo(() => {
    const safeSim = Math.max(1, Math.min(safeMax, Math.floor(Number(simulatedCount) || 1)));
    const calc = calculateSoloPrizes({
      paidPlayers: safeSim,
      collection: safeSim * entryFee,
    });
    return {
      ...calc,
      rankGroups: groupSoloRankPrizes(calc.ranks),
    };
  }, [simulatedCount, safeMax, entryFee]);

  if (!open || typeof document === "undefined") return null;

  const isEstimate = !isCancelled && !isFrozen && tab === "estimate";
  const activeCount = isEstimate ? simulatedCalc.paidPlayers : liveCount;
  const activePool = isEstimate ? simulatedCalc.pool : Number(soloState?.pool || 0);
  const activeRanks = isEstimate
    ? simulatedCalc.ranks
    : Array.isArray(soloState?.ranks)
      ? soloState.ranks
      : [];
  const activeGroups = isEstimate
    ? simulatedCalc.rankGroups
    : Array.isArray(soloState?.rankGroups)
      ? soloState.rankGroups
      : [];

  const title = tournament?.name || tournament?.tournament_name || "Solo Tournament";
  const mapName = tournament?.map || "";
  const matchDate = tournament?.date || "";
  const matchTime = tournament?.time || "";

  return createPortal(
    <div
      className="spm-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="spm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spm-title"
      >
        {/* Header */}
        <header className="spm-header">
          <div className="spm-title-wrap">
            <span className="spm-eyebrow">
              <Trophy size={13} /> SOLO PRIZE BREAKDOWN
            </span>
            <h2 id="spm-title" className="spm-title">
              {title}
            </h2>
            <p className="spm-meta">
              {[mapName, matchDate, matchTime].filter(Boolean).join(" · ") ||
                "Solo Classic Match"}
              {" · "}
              <strong className="ca-mono">
                {entryFee === 0 ? "FREE" : `₹${entryFee} Entry`}
              </strong>
            </p>
          </div>

          <button
            type="button"
            className="spm-close-btn"
            onClick={onClose}
            aria-label="Close prize breakdown"
          >
            <X size={18} />
          </button>
        </header>

        {isCancelled ? (
          <div className="spm-cancelled-body">
            <div className="spm-cancelled-badge">
              <Ban size={18} />
              <span>{SOLO_CANCELLED_BADGE}</span>
            </div>
            <p>
              This match session was cancelled and all paid entry fees have been
              refunded. You can check the refund entry inside your Wallet History.
            </p>
          </div>
        ) : (
          <div className="spm-body">
            {/* Mode Tabs */}
            {!isFrozen && (
              <div className="spm-tabs" role="tablist" aria-label="Prize view mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "live"}
                  className={`spm-tab ${tab === "live" ? "is-active" : ""}`}
                  onClick={() => setTab("live")}
                >
                  <Radio size={13} />
                  <span>Live Now ({liveCount} Joined)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === "estimate"}
                  className={`spm-tab ${tab === "estimate" ? "is-active" : ""}`}
                  onClick={() => setTab("estimate")}
                >
                  <SlidersHorizontal size={13} />
                  <span>Estimate by Players</span>
                </button>
              </div>
            )}

            {/* Locked Notice */}
            {isFrozen && (
              <div className="spm-frozen-banner">
                <Lock size={14} />
                <span>
                  Payouts are locked for this session based on{" "}
                  <strong>{liveCount}</strong> paid players.
                </span>
              </div>
            )}

            {/* Interactive Estimator Controls */}
            {isEstimate && (
              <div className="spm-estimator-box">
                <div className="spm-estimator-head">
                  <label htmlFor="spm-player-slider">
                    If players join &amp; pay:
                  </label>
                  <strong className="ca-mono">
                    {simulatedCalc.paidPlayers} / {safeMax} Players
                  </strong>
                </div>

                <input
                  id="spm-player-slider"
                  type="range"
                  min={1}
                  max={safeMax}
                  value={simulatedCalc.paidPlayers}
                  onChange={(e) => setSimulatedCount(Number(e.target.value))}
                  className="spm-slider"
                />

                <div className="spm-preset-row">
                  {presets.map((count) => (
                    <button
                      key={count}
                      type="button"
                      className={`spm-preset-chip ${
                        simulatedCalc.paidPlayers === count ? "is-active" : ""
                      }`}
                      onClick={() => setSimulatedCount(count)}
                    >
                      {count === safeMax ? `Full (${count})` : `${count} Players`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Key Summary Strip */}
            <div className="spm-summary-strip">
              <div className="spm-summary-item">
                <span>
                  <Users size={12} /> {isEstimate ? "Simulated Players" : "Joined Players"}
                </span>
                <strong className="ca-mono">
                  {activeCount} / {safeMax}
                </strong>
              </div>
              <div className="spm-summary-item">
                <span>Entry Fee</span>
                <strong className="ca-mono">
                  {entryFee === 0 ? "FREE" : `₹${entryFee}`}
                </strong>
              </div>
              <div className="spm-summary-item is-gold">
                <span>Winning Ranks</span>
                <strong className="ca-mono">
                  {activeCount > 0 ? `Top ${Math.min(10, activeCount)}` : "Top 10"}
                </strong>
              </div>
            </div>

            {/* Compact Tier Highlights when >= 4 ranks */}
            {activeGroups.length >= 4 && (
              <div className="spm-tier-strip">
                {activeGroups.map((tier) => (
                  <div
                    key={tier.label}
                    className={`spm-tier-pill ${
                      tier.startRank === 1 ? "is-first" : ""
                    }`}
                  >
                    <span>{tier.label}</span>
                    <strong className="ca-mono">
                      ₹{tier.amount.toLocaleString("en-IN")}
                    </strong>
                  </div>
                ))}
              </div>
            )}

            {/* Exact Rank Breakdown List */}
            {activeRanks.length > 0 ? (
              <div className="spm-ranks-grid">
                {activeRanks.map((row) => (
                  <div
                    key={row.rank}
                    className={`spm-rank-row ${
                      row.rank === 1
                        ? "is-gold"
                        : row.rank === 2
                          ? "is-silver"
                          : row.rank === 3
                            ? "is-bronze"
                            : ""
                    }`}
                  >
                    <span className="spm-rank-badge ca-mono">#{row.rank}</span>
                    <span className="spm-rank-label">
                      {row.rank === 1
                        ? "1st Place"
                        : row.rank === 2
                          ? "2nd Place"
                          : row.rank === 3
                            ? "3rd Place"
                            : `Rank #${row.rank}`}
                    </span>
                    <strong className="spm-rank-amount ca-mono">
                      ₹{row.amount.toLocaleString("en-IN")}
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <div className="spm-empty-live">
                <Trophy size={20} />
                <div>
                  <strong>Waiting for first paid player</strong>
                  <p>
                    Tap &ldquo;Estimate by Players&rdquo; above to preview prizes
                    for 5, 10, 30, or {safeMax} players.
                  </p>
                </div>
              </div>
            )}

            {/* Subtle Hint for Low Current Player Count */}
            {!isEstimate && !isFrozen && liveCount < 10 && (
              <div className="spm-hint-box">
                <span>
                  Right now only <strong>{liveCount}</strong> player
                  {liveCount === 1 ? "" : "s"} joined. As more players pay &amp;
                  join, prizes automatically increase up to{" "}
                  <strong>Top 10 winners</strong>.
                </span>
                <button
                  type="button"
                  className="spm-hint-link"
                  onClick={() => setTab("estimate")}
                >
                  Check Full Lobby Prizes →
                </button>
              </div>
            )}

            <p className="spm-footnote">
              Calculated from total paid entries ({isEstimate ? "estimated" : "live"}{" "}
              prize pool: ₹{activePool.toLocaleString("en-IN")}). Ranks 4–10
              always receive equal amounts. Ranks 11 and below receive ₹0. No
              per-kill payout.
            </p>
          </div>
        )}

        {/* Footer Actions */}
        <footer className="spm-footer">
          <button
            type="button"
            className="ca-btn-secondary spm-footer-btn"
            onClick={onClose}
          >
            Close
          </button>

          {!isCancelled && !isJoined && !isFull && tournamentId && (
            <Link
              to={`/tournaments/${tournamentId}`}
              className="ca-btn-primary spm-footer-btn"
              onClick={onClose}
            >
              <span>Join Lobby</span>
              <ArrowUpRight size={15} />
            </Link>
          )}
        </footer>
      </div>
    </div>,
    document.body
  );
};

export default SoloPrizeModal;
