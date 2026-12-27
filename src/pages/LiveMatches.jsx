import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Radio,
  History,
  Copy,
  Check,
  Trophy,
  ArrowLeft,
  ArrowRight,
  Crown,
  AlertTriangle,
  RefreshCw,
  KeyRound,
  Eye,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { getProfileId, getAuthHeaders } from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import { fetchTournamentApi } from "../utils/tournamentApi";
import {
  buildCompletedLookupSets,
  fetchCompletedStatusRowsFromSupabase,
  filterOutDeletedTournaments,
  getNormalizedMatchId,
  isMatchCompletedOrSettled,
} from "../utils/matchLifecycle";
import {
  isSoloClassicTournament,
  calculateSoloPrizes,
  groupSoloRankPrizes,
  SOLO_FOOTNOTE,
} from "../utils/soloPrize";
import SoloPrizeModal from "../components/SoloPrizeModal";
import "./LiveMatches.css";

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatTime = (value) => {
  if (!value) return "—";
  const parts = String(value).split(":");
  if (parts.length < 2) return value;
  const date = new Date();
  date.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const getAmount = (value) => Number(value || 0);

function LiveMatches() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState("live");
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [liveMatches, setLiveMatches] = useState([]);
  const [historyMatches, setHistoryMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [prizeModalData, setPrizeModalData] = useState(null);

  const profileId = getProfileId();

  const loadMatches = useCallback(async () => {
    if (!profileId) {
      setError("User profile not found. Please sign in again.");
      setLoading(false);
      return;
    }

    try {
      setError("");
      const encodedProfileId = encodeURIComponent(profileId);
      const headers = getAuthHeaders({ Accept: "application/json" });

      const [liveResponse, historyResponse] = await Promise.all([
        fetchTournamentApi(
          `/api/player/live-matches?profileId=${encodedProfileId}`,
          { headers }
        ),
        fetchTournamentApi(
          `/api/player/match-history?profileId=${encodedProfileId}`,
          { headers }
        ),
      ]);

      const liveData = await liveResponse.json().catch(() => ({}));
      const historyData = await historyResponse.json().catch(() => ({}));

      if (!liveResponse.ok) {
        throw new Error(liveData.error || "Unable to load live matches.");
      }

      if (!historyResponse.ok) {
        throw new Error(historyData.error || "Unable to load match history.");
      }

      const rawLiveMatches = Array.isArray(liveData.matches)
        ? liveData.matches
        : [];
      const rawHistoryMatches = Array.isArray(historyData.matches)
        ? historyData.matches
        : [];

      const tournamentIds = Array.from(
        new Set(
          [...rawLiveMatches, ...rawHistoryMatches]
            .map(getNormalizedMatchId)
            .filter(Boolean)
        )
      );
      const {
        sessions,
        tournaments,
        existingTournamentIds,
        tournamentsQueryOk,
      } = await fetchCompletedStatusRowsFromSupabase(tournamentIds);

      const { completedTournamentIds, completedMatchKeys } =
        buildCompletedLookupSets({
          historyMatches: rawHistoryMatches,
          sessions,
          tournaments,
        });

      const existingLiveMatches = filterOutDeletedTournaments(rawLiveMatches, {
        existingTournamentIds,
        tournamentsQueryOk,
      });
      const existingHistoryMatches = filterOutDeletedTournaments(
        rawHistoryMatches,
        {
          existingTournamentIds,
          tournamentsQueryOk,
        }
      );

      const activeLiveMatches = existingLiveMatches.filter(
        (m) =>
          !isMatchCompletedOrSettled(m, {
            completedTournamentIds,
            completedMatchKeys,
            isLiveView: true,
          })
      );

      setLiveMatches(activeLiveMatches);
      setHistoryMatches(existingHistoryMatches);
    } catch (err) {
      setError(err.message || "Unable to load match data.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    loadMatches();

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadMatches();
      }
    }, 12000);

    const unsubTournaments = subscribeTableChanges({
      channelPrefix: "live-matches-sync",
      table: "create_tournament",
      onEvent: () => loadMatches(),
      onSync: (status) => {
        if (status === "resumed" || status === "online") loadMatches();
      },
    });

    const unsubSessions = subscribeTableChanges({
      channelPrefix: "live-matches-sessions",
      table: "match_sessions",
      pollIntervalMs: 0,
      onEvent: () => loadMatches(),
    });

    const unsubJoins = subscribeTableChanges({
      channelPrefix: "live-matches-joins",
      table: "tournament_joins",
      pollIntervalMs: 0,
      onEvent: () => loadMatches(),
    });

    return () => {
      clearInterval(interval);
      unsubTournaments();
      unsubSessions();
      unsubJoins();
    };
  }, [loadMatches]);

  const handleCopy = async (id, label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedKey(`${id}-${label}`);
      toast.success(`${label} copied.`);
      window.setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      toast.error(`Unable to copy ${label}.`);
    }
  };

  const getMyResult = (match) => {
    const results = Array.isArray(match.results) ? match.results : [];
    return results.find(
      (player) => String(player.profile_id) === String(profileId)
    );
  };

  const getPlayerName = (player) =>
    player.player_name ||
    player.bgmi_name ||
    player.profile_name ||
    "Unknown Player";

  const getPlayerRank = (player) =>
    player.rank_position || player.rank || "—";

  const getRankNumber = (player) =>
    Number(player.rank_position || player.rank) || 999999;

  const getPlayerWinning = (player) =>
    getAmount(
      player.total_winning ?? player.amount ?? player.winning_amount
    );

  const sortedResults = [...(selectedMatch?.results || [])].sort(
    (a, b) => getRankNumber(a) - getRankNumber(b)
  );
  const topPlayer = sortedResults[0];

  return (
    <div className="ca-page-shell live-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Radio size={14} /> LIVE MATCH TELEMETRY
          </span>
          <h1 className="ca-page-title">Match Center</h1>
          <p className="ca-page-subtitle">
            Monitor active BGMI rooms, copy live credentials, and review verified match standings.
          </p>
        </div>

        <button
          type="button"
          className="ca-btn-secondary"
          onClick={() => {
            setLoading(true);
            loadMatches();
          }}
        >
          <RefreshCw size={15} />
          <span>Sync Center</span>
        </button>
      </header>

      {/* Tabs */}
      <div className="match-tabs">
        <button
          type="button"
          className={`match-tab ${activeTab === "live" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("live");
            setSelectedMatch(null);
          }}
        >
          <span className="tab-live-dot" />
          <span>Live Matches</span>
          <span className="tab-count ca-mono">{liveMatches.length}</span>
        </button>

        <button
          type="button"
          className={`match-tab ${activeTab === "history" ? "active" : ""}`}
          onClick={() => {
            setActiveTab("history");
            setSelectedMatch(null);
          }}
        >
          <History size={15} />
          <span>Match History</span>
          <span className="tab-count ca-mono">{historyMatches.length}</span>
        </button>
      </div>

      {loading ? (
        <div className="matches-grid">
          {[1, 2, 3].map((item) => (
            <div key={item} className="ca-skeleton live-skeleton-card" />
          ))}
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Matches</h3>
          <p>{error}</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => {
              setLoading(true);
              loadMatches();
            }}
          >
            <RefreshCw size={15} />
            <span>Try Again</span>
          </button>
        </div>
      ) : (
        <>
          {/* LIVE MATCHES */}
          {activeTab === "live" && (
            <section className="matches-section">
              <div className="section-heading">
                <div>
                  <h2>Active Live Rooms</h2>
                  <p>Currently running tournaments synced every 12 seconds</p>
                </div>
                <span className="live-status-label">
                  <span className="live-status-dot" />
                  LIVE NOW
                </span>
              </div>

              {liveMatches.length > 0 ? (
                <div className="matches-grid">
                  {liveMatches.map((match) => {
                    const matchKey = match.match_key || match.id;
                    const joined = Number(match.joined_players || 0);
                    const totalSlots = Number(
                      match.total_slots || match.slots || 50
                    );
                    const progressPct = Math.min(
                      100,
                      Math.round((joined / Math.max(totalSlots, 1)) * 100)
                    );
                    const credsAvailable = Boolean(
                      match.room_id && match.room_password
                    );
                    const isSoloClassic = isSoloClassicTournament(match);
                    const entryFee = getAmount(match.entry_fee);
                    const rawPrizePool = getAmount(match.prize_pool);
                    const isFrozen = Boolean(match.frozen_at);
                    const effectivePaidPlayers =
                      isFrozen &&
                      match.frozen_player_count !== undefined &&
                      match.frozen_player_count !== null
                        ? Math.max(0, Math.floor(Number(match.frozen_player_count) || 0))
                        : joined;
                    const effectiveCollection =
                      isFrozen &&
                      match.frozen_collection !== undefined &&
                      match.frozen_collection !== null
                        ? Math.max(0, Number(match.frozen_collection) || 0)
                        : effectivePaidPlayers * entryFee;
                    const soloCalc = isSoloClassic
                      ? calculateSoloPrizes({
                          paidPlayers: effectivePaidPlayers,
                          collection: effectiveCollection,
                        })
                      : null;
                    const soloRankGroups = soloCalc
                      ? groupSoloRankPrizes(soloCalc.ranks)
                      : [];
                    const soloState = soloCalc
                      ? {
                          entryFee,
                          paidPlayers: soloCalc.paidPlayers,
                          collection: soloCalc.collection,
                          pool: soloCalc.pool,
                          sumPrizes: soloCalc.sumPrizes,
                          commission: soloCalc.commission,
                          ranks: soloCalc.ranks,
                          rankGroups: soloRankGroups,
                          isFrozen,
                          isCancelledRefunded: false,
                          footnote: SOLO_FOOTNOTE,
                        }
                      : null;

                    return (
                      <motion.article
                        className="match-card"
                        key={matchKey}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                      >
                        <div className="match-card-top">
                          <span className="match-game-tag">BGMI</span>
                          <span className="match-live-tag">
                            <span />
                            LIVE
                          </span>
                        </div>

                        <div className="match-card-title">
                          <h3>{match.name || match.tournament_name}</h3>
                          <p className="ca-mono">
                            {match.tournament_id} ·{" "}
                            {match.mode || match.game_mode || "Classic"}
                          </p>
                        </div>

                        <div className="match-info-grid">
                          <div className="match-info-item">
                            <span>MAP</span>
                            <strong>{match.map || "—"}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>DATE</span>
                            <strong>{formatDate(match.date)}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>TIME</span>
                            <strong>{formatTime(match.time)}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>ENTRY FEE</span>
                            <strong className="ca-mono">
                              ₹{entryFee}
                            </strong>
                          </div>
                        </div>

                        <div className="match-player-progress">
                          <div className="player-progress-heading">
                            <span>Players Joined</span>
                            <strong className="ca-mono">
                              {joined}/{totalSlots}
                            </strong>
                          </div>
                          <div className="player-progress-track">
                            <div
                              className="player-progress-fill"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        {isSoloClassic && soloState ? (
                          <div className="live-solo-prize-box">
                            <div className="live-solo-prize-head">
                              <div className="live-solo-prize-meta">
                                <span className="live-solo-prize-label">
                                  <Trophy size={13} />
                                  {isFrozen ? "Locked Prize Pool" : "Live Prize Pool"}
                                </span>
                                {soloState.pool > 0 ? (
                                  <strong className="ca-mono live-solo-prize-val">
                                    ₹{soloState.pool.toLocaleString("en-IN")}
                                  </strong>
                                ) : (
                                  <span className="live-solo-prize-pending">
                                    Dynamic
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                className="live-solo-view-btn"
                                onClick={() =>
                                  setPrizeModalData({
                                    tournament: match,
                                    tournamentId:
                                      match.tournament_id || match.id || "",
                                    maxSlots: totalSlots,
                                    soloState,
                                  })
                                }
                              >
                                <Eye size={13} />
                                <span>View</span>
                              </button>
                            </div>

                            {soloRankGroups.length > 0 ? (
                              <div className="live-solo-rank-pills">
                                {soloRankGroups.map((tier) => (
                                  <div
                                    key={tier.label}
                                    className={`live-solo-rank-pill ${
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
                            ) : (
                              <p className="live-solo-prize-note">
                                Top {Math.min(10, totalSlots)} winners split the pool dynamically as players join.
                              </p>
                            )}
                          </div>
                        ) : rawPrizePool > 0 ? (
                          <div className="match-prize-row">
                            <span>Prize Pool</span>
                            <strong className="ca-mono">
                              ₹{rawPrizePool.toLocaleString("en-IN")}
                            </strong>
                          </div>
                        ) : null}

                        <div className="room-details">
                          <div className="room-detail-heading">
                            <span className="room-head-label">
                              <KeyRound size={13} /> ROOM DETAILS
                            </span>
                            <span
                              className={`room-ready ${
                                credsAvailable ? "ready" : "waiting"
                              }`}
                            >
                              {credsAvailable ? "AVAILABLE" : "NOT SHARED"}
                            </span>
                          </div>

                          <div className="room-detail-item">
                            <span>Room ID</span>
                            <div className="room-detail-val">
                              <strong className="ca-mono">
                                {match.room_id || "Waiting for host"}
                              </strong>
                              {match.room_id && (
                                <button
                                  type="button"
                                  className="live-copy-btn"
                                  onClick={() =>
                                    handleCopy(matchKey, "Room ID", match.room_id)
                                  }
                                  aria-label="Copy Room ID"
                                >
                                  {copiedKey === `${matchKey}-Room ID` ? (
                                    <Check size={13} />
                                  ) : (
                                    <Copy size={13} />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="room-detail-item">
                            <span>Password</span>
                            <div className="room-detail-val">
                              <strong className="ca-mono">
                                {match.room_password || "Waiting for host"}
                              </strong>
                              {match.room_password && (
                                <button
                                  type="button"
                                  className="live-copy-btn"
                                  onClick={() =>
                                    handleCopy(
                                      matchKey,
                                      "Room Password",
                                      match.room_password
                                    )
                                  }
                                  aria-label="Copy Room Password"
                                >
                                  {copiedKey === `${matchKey}-Room Password` ? (
                                    <Check size={13} />
                                  ) : (
                                    <Copy size={13} />
                                  )}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </motion.article>
                    );
                  })}
                </div>
              ) : (
                <div className="ca-empty-state">
                  <div className="ca-empty-icon">
                    <Radio size={24} />
                  </div>
                  <h3>No Live Matches Running</h3>
                  <p>
                    You do not have an active match live right now. Join a tournament to participate.
                  </p>
                  <Link to="/tournaments" className="ca-btn-primary">
                    Explore Tournaments
                  </Link>
                </div>
              )}
            </section>
          )}

          {/* MATCH HISTORY */}
          {activeTab === "history" && !selectedMatch && (
            <section className="matches-section">
              <div className="section-heading">
                <div>
                  <h2>Completed Matches</h2>
                  <p>Final ranks, kill counts, and prize credits</p>
                </div>
                <span className="completed-status-label">COMPLETED</span>
              </div>

              {historyMatches.length > 0 ? (
                <div className="matches-grid">
                  {historyMatches.map((match) => {
                    const myResult = getMyResult(match);
                    return (
                      <motion.article
                        className="match-card history-card"
                        key={match.match_key || match.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                      >
                        <div className="match-card-top">
                          <span className="match-game-tag">BGMI</span>
                          <span className="completed-match-tag">COMPLETED</span>
                        </div>

                        <div className="match-card-title">
                          <h3>{match.name || match.tournament_name}</h3>
                          <p className="ca-mono">
                            {match.tournament_id} ·{" "}
                            {match.mode || match.game_mode || "Classic"}
                          </p>
                        </div>

                        <div className="match-info-grid">
                          <div className="match-info-item">
                            <span>MAP</span>
                            <strong>{match.map || "—"}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>DATE</span>
                            <strong>{formatDate(match.date)}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>TIME</span>
                            <strong>{formatTime(match.time)}</strong>
                          </div>
                          <div className="match-info-item">
                            <span>PLAYERS</span>
                            <strong className="ca-mono">
                              {match.total_players || 0}
                            </strong>
                          </div>
                        </div>

                        <div className="match-prize-row">
                          <span>Total Prize Pool</span>
                          <strong className="ca-mono">
                            ₹
                            {getAmount(match.prize_pool) > 0
                              ? getAmount(match.prize_pool)
                              : Array.isArray(match.results)
                              ? match.results.reduce(
                                  (sum, r) => sum + getPlayerWinning(r),
                                  0
                                )
                              : 0}
                          </strong>
                        </div>

                        <div className="my-match-performance">
                          {myResult ? (
                            <>
                              <div className="my-performance-label">
                                YOUR PERFORMANCE
                              </div>
                              <div className="my-performance-data">
                                <div>
                                  <span>RANK</span>
                                  <strong className="ca-mono">
                                    #{getPlayerRank(myResult)}
                                  </strong>
                                </div>
                                <div>
                                  <span>KILLS</span>
                                  <strong className="ca-mono">
                                    {getAmount(myResult.kills)}
                                  </strong>
                                </div>
                                <div>
                                  <span>WINNING</span>
                                  <strong className="ca-mono">
                                    ₹{getPlayerWinning(myResult)}
                                  </strong>
                                </div>
                              </div>
                            </>
                          ) : (
                            <div className="no-performance">
                              Your result sheet is awaiting confirmation.
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          className="ca-btn-primary view-rank-btn"
                          onClick={() => setSelectedMatch(match)}
                        >
                          <span>View Full Results</span>
                          <ArrowRight size={15} />
                        </button>
                      </motion.article>
                    );
                  })}
                </div>
              ) : (
                <div className="ca-empty-state">
                  <div className="ca-empty-icon">
                    <Trophy size={24} />
                  </div>
                  <h3>No Completed Matches Yet</h3>
                  <p>
                    Your completed tournament standings and prize payouts will appear here.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* FULL RESULTS TABLE */}
          {activeTab === "history" && selectedMatch && (
            <section className="result-section">
              <button
                type="button"
                className="ca-btn-secondary back-to-history-btn"
                onClick={() => setSelectedMatch(null)}
              >
                <ArrowLeft size={15} />
                <span>Back to Match History</span>
              </button>

              <div className="result-header">
                <div>
                  <span className="result-overline">TOURNAMENT RESULTS</span>
                  <h2>
                    {selectedMatch.name || selectedMatch.tournament_name}
                  </h2>
                  <p>
                    {selectedMatch.tournament_id} · {selectedMatch.map} ·{" "}
                    {formatDate(selectedMatch.date)} ·{" "}
                    {formatTime(selectedMatch.time)}
                  </p>
                </div>
                <span className="result-completed-badge">COMPLETED</span>
              </div>

              {topPlayer && getRankNumber(topPlayer) === 1 && (
                <div className="winner-highlight">
                  <div className="winner-crown">
                    <Crown size={24} />
                  </div>
                  <div className="winner-text">
                    <span>TOURNAMENT WINNER</span>
                    <h3>{getPlayerName(topPlayer)}</h3>
                  </div>
                  <div className="winner-reward">
                    <span>WINNING AMOUNT</span>
                    <strong className="ca-mono">
                      ₹{getPlayerWinning(topPlayer)}
                    </strong>
                  </div>
                </div>
              )}

              <div className="result-table-container">
                <div className="result-table-heading">
                  <div>
                    <h3>Player Standings</h3>
                    <p>Official placement, eliminations, and payouts</p>
                  </div>
                  <span className="ca-mono">
                    {sortedResults.length} PLAYERS
                  </span>
                </div>

                <div className="result-table-scroll">
                  <table className="result-table">
                    <thead>
                      <tr>
                        <th>RANK</th>
                        <th>BGMI NAME</th>
                        <th>KILLS</th>
                        <th>WINNING</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedResults.map((player, index) => {
                        const isMe =
                          String(player.profile_id) === String(profileId);
                        const rankNumber = getRankNumber(player);

                        return (
                          <tr
                            key={player.join_id || player.id || index}
                            className={`${rankNumber === 1 ? "winner-row" : ""} ${
                              isMe ? "my-result-row" : ""
                            }`}
                          >
                            <td className="ca-mono">
                              <span className="rank-cell">
                                {rankNumber === 1 ? (
                                  <Trophy size={15} className="rank-trophy" />
                                ) : (
                                  `#${getPlayerRank(player)}`
                                )}
                              </span>
                            </td>
                            <td>
                              <div className="player-name-cell">
                                <strong>{getPlayerName(player)}</strong>
                                {rankNumber === 1 && (
                                  <span className="winner-player-label">
                                    WINNER
                                  </span>
                                )}
                                {isMe && (
                                  <span className="you-player-label">YOU</span>
                                )}
                              </div>
                            </td>
                            <td className="ca-mono">
                              <strong className="kills-value">
                                {getAmount(player.kills)}
                              </strong>
                            </td>
                            <td className="ca-mono">
                              <strong className="amount-value">
                                ₹{getPlayerWinning(player)}
                              </strong>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <SoloPrizeModal
        open={Boolean(prizeModalData)}
        onClose={() => setPrizeModalData(null)}
        tournament={prizeModalData?.tournament}
        tournamentId={prizeModalData?.tournamentId}
        maxSlots={prizeModalData?.maxSlots || 50}
        soloState={prizeModalData?.soloState}
        isJoined={true}
      />
    </div>
  );
}

export default LiveMatches;
