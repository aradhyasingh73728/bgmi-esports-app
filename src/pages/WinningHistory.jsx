import React, { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Trophy,
  RefreshCw,
  Wallet,
  Gamepad2,
  Award,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from "lucide-react";
import { getProfileId, getAuthHeaders } from "../utils/security";
import { fetchTournamentApi } from "../utils/tournamentApi";
import "./WinningHistory.css";

const getAmount = (item) =>
  Number(item.total_winning ?? item.winner_prize ?? item.totalWinning ?? 0);

const WinningHistory = () => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchWinningHistory = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const profileId = getProfileId();
      if (!profileId) {
        throw new Error(
          "Profile ID not found. Please log out and sign in again."
        );
      }

      const response = await fetchTournamentApi(
        `/api/my-winning-history?profileId=${encodeURIComponent(profileId)}`,
        {
          method: "GET",
          headers: getAuthHeaders({ Accept: "application/json" }),
        }
      );

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            `Winning History API failed (${response.status})`
        );
      }

      const records = Array.isArray(data)
        ? data
        : Array.isArray(data.history)
        ? data.history
        : Array.isArray(data.data)
        ? data.data
        : [];

      setHistory(records);
    } catch (err) {
      setError(err.message || "Unable to load winning history.");
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWinningHistory();
  }, [fetchWinningHistory]);

  const totalWinning = history.reduce((total, item) => {
    const amount = getAmount(item);
    return total + (Number.isFinite(amount) ? amount : 0);
  }, 0);

  const winningMatches = history.filter((item) => getAmount(item) > 0).length;

  const getStatus = (item) =>
    String(item.payout_status || item.status || "Pending").toLowerCase();

  const formatDate = (date) => {
    if (!date) return "Date unavailable";
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) return date;
    return parsedDate.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="ca-page-shell winning-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Trophy size={14} /> PRIZE LEDGER
          </span>
          <h1 className="ca-page-title">Winning History</h1>
          <p className="ca-page-subtitle">
            Track verified tournament placements, eliminations, and prize payouts.
          </p>
        </div>

        <button
          type="button"
          className="ca-btn-secondary"
          onClick={fetchWinningHistory}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </header>

      {/* Summary Stats */}
      <section className="winning-stats">
        <div className="winning-stat-card total">
          <div className="winning-stat-icon green">
            <Wallet size={20} />
          </div>
          <div>
            <span>Total Earnings</span>
            <h2 className="ca-mono">₹{totalWinning.toFixed(2)}</h2>
          </div>
        </div>

        <div className="winning-stat-card">
          <div className="winning-stat-icon red">
            <Gamepad2 size={20} />
          </div>
          <div>
            <span>Matches Recorded</span>
            <h2 className="ca-mono">{history.length}</h2>
          </div>
        </div>

        <div className="winning-stat-card">
          <div className="winning-stat-icon gold">
            <Award size={20} />
          </div>
          <div>
            <span>Winning Matches</span>
            <h2 className="ca-mono">{winningMatches}</h2>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="winning-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ca-skeleton winning-skeleton" />
          ))}
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Winning History</h3>
          <p>{error}</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={fetchWinningHistory}
          >
            Retry
          </button>
        </div>
      ) : history.length === 0 ? (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Trophy size={24} />
          </div>
          <h3>No Winning History Yet</h3>
          <p>
            Your tournament results and prize credits appear here once match scoreboards are published.
          </p>
          <Link to="/tournaments" className="ca-btn-primary">
            Explore Tournaments
          </Link>
        </div>
      ) : (
        <div className="winning-list">
          {history.map((item, index) => {
            const prize = getAmount(item);
            const status = getStatus(item);
            return (
              <article
                className="winning-match-card"
                key={item.id || item.result_id || index}
              >
                <div className="winning-card-top">
                  <div className="winning-tournament-info">
                    <div className="winning-trophy">
                      <Trophy size={18} />
                    </div>
                    <div>
                      <h3>{item.tournament_name || item.name || "Tournament"}</h3>
                      <span>
                        {item.mode || item.type || "Match"}
                        {item.map ? ` · ${item.map}` : ""}
                      </span>
                    </div>
                  </div>

                  <div className={`winning-status ${status}`}>
                    {status === "paid" ? (
                      <>
                        <CheckCircle2 size={14} />
                        <span>Paid</span>
                      </>
                    ) : (
                      <>
                        <Clock size={14} />
                        <span>{status}</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="winning-match-details">
                  <div>
                    <span>Match Date</span>
                    <strong>
                      {formatDate(
                        item.tournament_date || item.date || item.created_at
                      )}
                    </strong>
                  </div>
                  <div>
                    <span>Kills</span>
                    <strong className="ca-mono">{item.kills ?? 0}</strong>
                  </div>
                  <div>
                    <span>Rank</span>
                    <strong className="ca-mono">
                      {item.rank_position ? `#${item.rank_position}` : "—"}
                    </strong>
                  </div>
                  <div>
                    <span>Winning</span>
                    <strong className="winning-amount ca-mono">
                      ₹{prize.toFixed(2)}
                    </strong>
                  </div>
                </div>

                {(item.transaction_id || item.transactionId) && (
                  <div className="winning-transaction">
                    <span>Transaction ID</span>
                    <strong className="ca-mono">
                      {item.transaction_id || item.transactionId}
                    </strong>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WinningHistory;
