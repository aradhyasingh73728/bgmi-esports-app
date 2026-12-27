import React, { memo, useState, useEffect, useCallback, useRef, useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Crosshair,
  Copy,
  Check,
  KeyRound,
  Clock,
  RefreshCw,
  Trophy,
  Calendar,
  MapPin,
  ShieldCheck,
  AlertTriangle,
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
import { isSoloClassicTournament, SOLO_FOOTNOTE } from "../utils/soloPrize";
import "./MyMatches.css";

const API_URL =
  window.location.hostname === "localhost"
    ? "http://localhost:5002"
    : "https://deposit-and-join-tournament-server-5002.onrender.com";

const cacheKeyFor = (profileId) => `bgmi_my_matches_v1_${profileId}`;

const readCache = (profileId) => {
  if (!profileId) return [];
  try {
    const raw = localStorage.getItem(cacheKeyFor(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((m) => !isMatchCompletedOrSettled(m))
      : [];
  } catch {
    return [];
  }
};

const writeCache = (profileId, list) => {
  if (!profileId) return;
  try {
    if (!Array.isArray(list) || list.length === 0) {
      localStorage.removeItem(cacheKeyFor(profileId));
    } else {
      localStorage.setItem(cacheKeyFor(profileId), JSON.stringify(list));
    }
  } catch {
    /* ignore quota errors */
  }
};

const removeDuplicateMatches = (matches) => {
  const uniqueMap = new Map();
  matches.forEach((match) => {
    const tournamentId = match.tournament_id ?? match.tournamentId ?? "";
    const bgmiId = match.bgmi_id ?? match.bgmiId ?? "";
    const profileId = match.profile_id ?? match.profileId ?? "";
    const matchId = match.id ?? "";

    const uniqueKey = matchId
      ? `id-${matchId}`
      : `${profileId}-${tournamentId}-${bgmiId}`;

    if (!uniqueMap.has(uniqueKey)) {
      uniqueMap.set(uniqueKey, match);
    }
  });
  return Array.from(uniqueMap.values());
};

const sortMatches = (matches) =>
  [...matches].sort(
    (a, b) =>
      new Date(b.joined_at || b.joinedAt || 0) -
      new Date(a.joined_at || a.joinedAt || 0)
  );

const formatTeamType = (teamType) => {
  const types = {
    solo: "Solo",
    duo: "Duo",
    squad: "Squad",
  };
  return types[teamType?.toLowerCase()] || teamType || "—";
};

const MatchCard = memo(({ match, index, onCopy }) => {
  const [copiedField, setCopiedField] = useState("");

  const fee = match.entry_fee ?? match.entryFee ?? match.entry ?? null;
  const prize = match.prize_pool ?? match.prizePool ?? match.winnerPrize ?? null;
  const perKill = match.per_kill ?? match.perKill ?? null;
  const teamType = match.team_type ?? match.teamType ?? null;
  const mode = match.mode ?? null;
  const map = match.map ?? null;
  const rulesShort = match.rules_short ?? match.rulesShort ?? null;
  const gun = match.gun ?? null;
  const tournamentId = match.tournament_id ?? match.tournamentId ?? null;
  const gameName = match.player_name ?? match.game_name ?? match.playerName ?? "—";
  const tournamentName = match.tournament_name ?? match.tournamentName ?? "Tournament";
  const matchDate = match.date ?? "—";
  const matchTime = match.time ?? "—";
  const bgmiId = match.bgmi_id ?? match.bgmiId ?? "—";
  const roomId = match.room_id ?? match.roomId ?? "";
  const roomPassword = match.room_password ?? match.roomPassword ?? "";
  const isSoloClassic = isSoloClassicTournament(match);

  const handleCopy = async (label, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedField(label);
      onCopy(`${label} copied to clipboard.`);
      window.setTimeout(() => setCopiedField(""), 1800);
    } catch {
      onCopy(`Unable to copy ${label}.`, "error");
    }
  };

  return (
    <motion.article
      className="ak-my-matches-card"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.24) }}
    >
      <div className="ak-my-matches-card-header">
        <div className="ak-my-matches-title-wrap">
          {tournamentId && (
            <span className="ak-my-matches-id ca-mono">#{tournamentId}</span>
          )}
          <h3>{tournamentName}</h3>
        </div>

        <span
          className={`ak-my-matches-status ${
            roomId ? "is-ready" : "is-registered"
          }`}
        >
          <ShieldCheck size={13} />
          {roomId ? "Room Ready" : "Registered"}
        </span>
      </div>

      <div className="ak-my-matches-meta-strip">
        {map && (
          <div className="ak-meta-chip">
            <MapPin size={13} />
            <span>{map}</span>
          </div>
        )}
        <div className="ak-meta-chip">
          <Calendar size={13} />
          <span>{matchDate}</span>
        </div>
        <div className="ak-meta-chip">
          <Clock size={13} />
          <span>{matchTime}</span>
        </div>
      </div>

      <div className="ak-my-matches-details">
        <div className="ak-my-matches-row">
          <span>IGN / Player</span>
          <strong className="ak-my-matches-highlight">{gameName}</strong>
        </div>

        <div className="ak-my-matches-row">
          <span>BGMI ID</span>
          <strong className="ak-my-matches-highlight ca-mono">{bgmiId}</strong>
        </div>

        {teamType && (
          <div className="ak-my-matches-row">
            <span>Team Format</span>
            <strong>{formatTeamType(teamType)}</strong>
          </div>
        )}

        {mode && (
          <div className="ak-my-matches-row">
            <span>Mode</span>
            <strong>{mode}</strong>
          </div>
        )}

        {gun && (
          <div className="ak-my-matches-row">
            <span>Weapon Rule</span>
            <strong>{gun}</strong>
          </div>
        )}

        <div className="ak-my-matches-row">
          <span>Entry Fee</span>
          <strong className="ca-mono">
            {fee !== null && fee !== "" ? `₹${fee}` : "—"}
          </strong>
        </div>

        {!isSoloClassic && perKill !== null && perKill !== "" && (
          <div className="ak-my-matches-row">
            <span>Per Kill</span>
            <strong className="ak-my-matches-highlight ca-mono">₹{perKill}</strong>
          </div>
        )}

        {isSoloClassic ? (
          <div className="ak-my-matches-rules-note">
            <span>Solo Prize Pool:</span> Dynamic rank-based payout from paid
            collection. {SOLO_FOOTNOTE}
          </div>
        ) : (
          prize !== null &&
          prize !== "" && (
            <div className="ak-my-matches-row">
              <span>Prize Pool</span>
              <strong className="ak-my-matches-prize ca-mono">₹{prize}</strong>
            </div>
          )
        )}

        {rulesShort && (
          <div className="ak-my-matches-rules-note">
            <span>Note:</span> {rulesShort}
          </div>
        )}
      </div>

      {roomId ? (
        <div className="ak-my-matches-room">
          <div className="ak-room-header">
            <KeyRound size={15} />
            <span>Custom Room Credentials</span>
          </div>

          <div className="ak-room-cred-grid">
            <div className="ak-room-cred-box">
              <span className="ak-room-cred-label">Room ID</span>
              <div className="ak-room-cred-val-row">
                <strong className="ca-mono">{roomId}</strong>
                <button
                  type="button"
                  className="ak-copy-btn"
                  onClick={() => handleCopy("Room ID", roomId)}
                  aria-label="Copy Room ID"
                >
                  {copiedField === "Room ID" ? (
                    <Check size={14} />
                  ) : (
                    <Copy size={14} />
                  )}
                </button>
              </div>
            </div>

            <div className="ak-room-cred-box">
              <span className="ak-room-cred-label">Password</span>
              <div className="ak-room-cred-val-row">
                <strong className="ca-mono">{roomPassword || "—"}</strong>
                {roomPassword && (
                  <button
                    type="button"
                    className="ak-copy-btn"
                    onClick={() => handleCopy("Room Password", roomPassword)}
                    aria-label="Copy Room Password"
                  >
                    {copiedField === "Room Password" ? (
                      <Check size={14} />
                    ) : (
                      <Copy size={14} />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="ak-my-matches-pending">
          <Clock size={15} />
          <span>Room ID & password unlock 10–15 mins before match start.</span>
        </div>
      )}
    </motion.article>
  );
});

const MyMatches = () => {
  const toast = useToast();
  const [profileId] = useState(() => getProfileId());
  const [allMatches, setAllMatches] = useState(() => readCache(getProfileId()));
  const [isInitialLoading, setIsInitialLoading] = useState(
    () => readCache(getProfileId()).length === 0
  );
  const [fetchError, setFetchError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [filterTab, setFilterTab] = useState("all");

  const requestIdRef = useRef(0);

  const handleCopyToast = useCallback(
    (msg, type = "success") => {
      if (type === "error") toast.error(msg);
      else toast.success(msg);
    },
    [toast]
  );

  const fetchMatches = useCallback(
    async (silent = false) => {
      if (!profileId) {
        setAllMatches([]);
        setIsInitialLoading(false);
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      if (!silent) setFetchError("");

      try {
        const encodedProfileId = encodeURIComponent(profileId);
        const headers = getAuthHeaders({ Accept: "application/json" });

        const [myMatchesResult, historyResult] = await Promise.allSettled([
          fetch(`${API_URL}/api/my-matches?profileId=${encodedProfileId}`, {
            method: "GET",
            headers,
            cache: "no-store",
          }),
          fetchTournamentApi(
            `/api/player/match-history?profileId=${encodedProfileId}`,
            { headers }
          ),
        ]);

        if (myMatchesResult.status !== "fulfilled") {
          throw myMatchesResult.reason || new Error("Unable to fetch registrations.");
        }

        const res = myMatchesResult.value;
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data?.message || data?.error || `HTTP ${res.status}`);
        }

        let historyMatches = [];
        if (historyResult.status === "fulfilled" && historyResult.value?.ok) {
          const historyData = await historyResult.value.json().catch(() => ({}));
          if (Array.isArray(historyData.matches)) {
            historyMatches = historyData.matches;
          }
        }

        if (currentRequestId !== requestIdRef.current) return;

        const matches = Array.isArray(data.matches) ? data.matches : [];
        const tournamentIds = matches.map(getNormalizedMatchId).filter(Boolean);
        const {
          sessions,
          tournaments,
          existingTournamentIds,
          tournamentsQueryOk,
        } = await fetchCompletedStatusRowsFromSupabase(tournamentIds);

        if (currentRequestId !== requestIdRef.current) return;

        const { completedTournamentIds, completedMatchKeys } =
          buildCompletedLookupSets({
            historyMatches,
            sessions,
            tournaments,
          });

        const existingMatches = filterOutDeletedTournaments(matches, {
          existingTournamentIds,
          tournamentsQueryOk,
        });

        const activeMatches = existingMatches.filter(
          (m) =>
            !isMatchCompletedOrSettled(m, {
              completedTournamentIds,
              completedMatchKeys,
            })
        );

        const nextList = sortMatches(removeDuplicateMatches(activeMatches));

        setAllMatches((previous) =>
          JSON.stringify(previous) === JSON.stringify(nextList)
            ? previous
            : nextList
        );
        writeCache(profileId, nextList);
        setFetchError("");
      } catch (error) {
        if (currentRequestId !== requestIdRef.current) return;
        if (!silent) {
          setFetchError(error.message || "Unable to fetch registrations.");
          setAllMatches((previous) => (previous.length > 0 ? previous : []));
        }
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsInitialLoading(false);
          setRefreshing(false);
        }
      }
    },
    [profileId]
  );

  useEffect(() => {
    fetchMatches(false);
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchMatches]);

  useEffect(() => {
    if (!profileId) return undefined;

    let timer;
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchMatches(true), 400);
    };

    const unsubJoins = subscribeTableChanges({
      channelPrefix: "mymatches-joins",
      table: "tournament_joins",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 12000,
      onEvent: scheduleRefresh,
      onSync: (status) => {
        if (status === "resumed" || status === "online" || status === "poll") {
          fetchMatches(true);
        }
      },
    });

    const unsubTournaments = subscribeTableChanges({
      channelPrefix: "mymatches-tour",
      table: "create_tournament",
      pollIntervalMs: 0,
      onEvent: scheduleRefresh,
    });

    const unsubSessions = subscribeTableChanges({
      channelPrefix: "mymatches-sessions",
      table: "match_sessions",
      pollIntervalMs: 0,
      onEvent: scheduleRefresh,
    });

    return () => {
      clearTimeout(timer);
      unsubJoins();
      unsubTournaments();
      unsubSessions();
    };
  }, [profileId, fetchMatches]);

  const counts = useMemo(() => {
    const ready = allMatches.filter((m) => Boolean(m.room_id ?? m.roomId)).length;
    return {
      all: allMatches.length,
      ready,
      pending: allMatches.length - ready,
    };
  }, [allMatches]);

  const filteredMatches = useMemo(() => {
    if (filterTab === "ready") {
      return allMatches.filter((m) => Boolean(m.room_id ?? m.roomId));
    }
    if (filterTab === "pending") {
      return allMatches.filter((m) => !(m.room_id ?? m.roomId));
    }
    return allMatches;
  }, [allMatches, filterTab]);

  return (
    <div className="ca-page-shell ak-my-matches-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Crosshair size={14} /> REGISTERED LOBBIES
          </span>
          <h1 className="ca-page-title">My Matches</h1>
          <p className="ca-page-subtitle">
            View your joined squads, entry details, and live Room ID & Password credentials.
          </p>
        </div>

        <button
          type="button"
          className="ca-btn-secondary"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            fetchMatches(false);
          }}
        >
          <RefreshCw size={15} className={refreshing ? "ak-spin" : ""} />
          <span>{refreshing ? "Syncing..." : "Refresh"}</span>
        </button>
      </header>

      {/* Filter Bar */}
      <div className="ak-matches-filter-bar">
        <button
          type="button"
          className={`ak-filter-tab ${filterTab === "all" ? "active" : ""}`}
          onClick={() => setFilterTab("all")}
        >
          All ({counts.all})
        </button>
        <button
          type="button"
          className={`ak-filter-tab ${filterTab === "ready" ? "active" : ""}`}
          onClick={() => setFilterTab("ready")}
        >
          Room Ready ({counts.ready})
        </button>
        <button
          type="button"
          className={`ak-filter-tab ${filterTab === "pending" ? "active" : ""}`}
          onClick={() => setFilterTab("pending")}
        >
          Pending Credentials ({counts.pending})
        </button>
      </div>

      {isInitialLoading && allMatches.length === 0 ? (
        <div className="ak-my-matches-list">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="ca-skeleton ak-match-skeleton" />
          ))}
        </div>
      ) : fetchError && allMatches.length === 0 ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Registrations</h3>
          <p>{fetchError}</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => {
              setIsInitialLoading(true);
              fetchMatches(false);
            }}
          >
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredMatches.length > 0 ? (
        <div className="ak-my-matches-list">
          {filteredMatches.map((match, index) => {
            const cardKey =
              match.id ??
              `${match.tournament_id ?? match.tournamentId ?? ""}-${
                match.bgmi_id ?? match.bgmiId ?? ""
              }-${index}`;
            return (
              <MatchCard
                key={cardKey}
                match={match}
                index={index}
                onCopy={handleCopyToast}
              />
            );
          })}
        </div>
      ) : (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Trophy size={24} />
          </div>
          <h3>
            {allMatches.length === 0
              ? "No Registered Matches Yet"
              : "No Matches in This Filter"}
          </h3>
          <p>
            {allMatches.length === 0
              ? "Join an active BGMI lobby from the Tournaments directory to track your slot and room details here."
              : "Switch back to All to inspect all of your registered brackets."}
          </p>
          {allMatches.length === 0 ? (
            <Link to="/tournaments" className="ca-btn-primary">
              Browse Tournaments
            </Link>
          ) : (
            <button
              type="button"
              className="ca-btn-secondary"
              onClick={() => setFilterTab("all")}
            >
              Show All Matches
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default MyMatches;