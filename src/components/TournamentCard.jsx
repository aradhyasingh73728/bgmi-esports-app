import { memo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  MapPin,
  Calendar,
  Clock,
  Users,
  Crosshair,
  Trophy,
  ArrowUpRight,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../supabaseClient";
import { getProfileId, getAuthHeaders } from "../utils/security";
import mapSanhokTactical from "../assets/images/map_sanhok_tactical_1796537117915.jpg";
import mapVikendiTactical from "../assets/images/map_vikendi_tactical_1796537117581.jpg";
import "./TournamentCard.css";

/* ==========================================
   API CONFIGURATION (PRESERVED)
========================================== */

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1";

const API_URL = isLocalhost
  ? "http://localhost:5002"
  : "https://deposit-and-join-tournament-server-5002.onrender.com";

const readJson = async (response) => {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const error = new Error(
      data.message || data.error || `HTTP ${response.status}`
    );
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};

const isTournamentNotFound = (error) => {
  const message = String(error?.message || "").toLowerCase();
  return (
    error?.status === 404 ||
    message.includes("tournament not found")
  );
};

/* ==========================================
   SHARED STATUS STORE (PRESERVED)
========================================== */

const statusCache = new Map();
const inFlight = new Map();
const listeners = new Map();
const activeEntries = new Map();
const deletedTournamentIds = new Set();

let totalRefs = 0;
let channel = null;
let pollTimer = null;
let debounceTimer = null;

const makeKey = (id, date, time, profileId) =>
  `${id}|${date}|${time}|${profileId || "guest"}`;

const notify = (key, value) => {
  listeners.get(key)?.forEach((listener) => listener(value));
};

const markTournamentDeleted = (entry) => {
  const { id, key } = entry;
  if (!id) return;

  deletedTournamentIds.add(id);

  const deletedStatus = {
    deleted: true,
    registered: 0,
    max: 0,
    joined: false,
  };

  statusCache.set(key, deletedStatus);
  activeEntries.delete(key);
  notify(key, deletedStatus);
};

const fetchStatus = (entry) => {
  const { key, id } = entry;

  if (deletedTournamentIds.has(id)) {
    const deletedStatus = {
      deleted: true,
      registered: 0,
      max: 0,
      joined: false,
    };
    statusCache.set(key, deletedStatus);
    notify(key, deletedStatus);
    return Promise.resolve();
  }

  if (inFlight.has(key)) {
    return inFlight.get(key);
  }

  const promise = (async () => {
    const slotsParams = new URLSearchParams({
      date: entry.date,
      time: entry.time,
    });

    const slotsRequest = fetch(
      `${API_URL}/api/tournament-slots-count/${encodeURIComponent(
        id
      )}?${slotsParams.toString()}`
    ).then(readJson);

    const joinRequest = entry.profileId
      ? fetch(
          `${API_URL}/api/check-join/${encodeURIComponent(
            id
          )}?${new URLSearchParams({
            profileId: entry.profileId,
            date: entry.date,
            time: entry.time,
          }).toString()}`,
          { headers: getAuthHeaders({ Accept: "application/json" }) }
        ).then(readJson)
      : Promise.resolve(null);

    const [slotsResult, joinResult] = await Promise.allSettled([
      slotsRequest,
      joinRequest,
    ]);

    if (slotsResult.status === "rejected") {
      if (isTournamentNotFound(slotsResult.reason)) {
        markTournamentDeleted(entry);
        return;
      }
      return;
    }

    if (deletedTournamentIds.has(id) || slotsResult.status !== "fulfilled") {
      return;
    }

    if (slotsResult.value?.deleted === true) {
      markTournamentDeleted(entry);
      return;
    }

    const previous = statusCache.get(key);
    let registered = previous?.registered ?? 0;
    let max = previous?.max ?? entry.fallbackMax;
    let joined = previous?.joined ?? false;

    const slotsData = slotsResult.value;
    const count = Number(slotsData?.registered ?? 0);
    const maxValue = Number(slotsData?.max ?? entry.fallbackMax);

    registered = Number.isFinite(count) && count >= 0 ? count : 0;
    max = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : entry.fallbackMax;

    if (joinResult.status === "fulfilled") {
      joined = Boolean(joinResult.value?.joined);
    }

    if (deletedTournamentIds.has(id)) return;

    const changed =
      !previous ||
      previous.registered !== registered ||
      previous.max !== max ||
      previous.joined !== joined;

    if (changed) {
      const next = {
        deleted: false,
        registered,
        max,
        joined,
      };
      statusCache.set(key, next);
      notify(key, next);
    }
  })()
    .catch(() => undefined)
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, promise);
  return promise;
};

const refreshAll = () => {
  activeEntries.forEach((entry) => {
    if (!deletedTournamentIds.has(entry.id)) {
      fetchStatus(entry);
    }
  });
};

const scheduleRefresh = () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    refreshAll();
  }, 500);
};

const onVisibilityChange = () => {
  if (document.visibilityState === "visible") {
    refreshAll();
  }
};

const startGlobalUpdates = () => {
  if (isSupabaseConfigured) {
    channel = supabase
      .channel("tournament-cards-live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tournament_joins",
        },
        scheduleRefresh
      )
      .subscribe();
  }

  pollTimer = setInterval(() => {
    if (document.visibilityState === "visible") {
      refreshAll();
    }
  }, 20000);

  document.addEventListener("visibilitychange", onVisibilityChange);
};

const stopGlobalUpdates = () => {
  clearTimeout(debounceTimer);
  clearInterval(pollTimer);
  debounceTimer = null;
  pollTimer = null;

  if (channel) {
    try {
      supabase.removeChannel(channel);
    } catch {
      // Ignore mock cleanup
    }
    channel = null;
  }

  document.removeEventListener("visibilitychange", onVisibilityChange);
};

const subscribeStatus = (entry, listener) => {
  const { key, id } = entry;

  if (!listeners.has(key)) {
    listeners.set(key, new Set());
  }
  listeners.get(key).add(listener);

  if (deletedTournamentIds.has(id)) {
    listener({
      deleted: true,
      registered: 0,
      max: 0,
      joined: false,
    });

    return () => {
      listeners.get(key)?.delete(listener);
      if (listeners.get(key)?.size === 0) {
        listeners.delete(key);
      }
    };
  }

  let active = activeEntries.get(key);
  if (!active) {
    active = { ...entry, refs: 0 };
    activeEntries.set(key, active);
  }

  active.refs += 1;
  totalRefs += 1;

  if (totalRefs === 1) {
    startGlobalUpdates();
  }

  fetchStatus(active);

  return () => {
    listeners.get(key)?.delete(listener);
    if (listeners.get(key)?.size === 0) {
      listeners.delete(key);
    }

    const current = activeEntries.get(key);
    if (current) {
      current.refs -= 1;
      if (current.refs <= 0) {
        activeEntries.delete(key);
      }
    }

    totalRefs -= 1;
    if (totalRefs <= 0) {
      totalRefs = 0;
      stopGlobalUpdates();
    }
  };
};

/* ==========================================
   VERIFIED MAP BACKGROUNDS (ZERO 404s)
========================================== */

const getTournamentBackground = (id, map, type) => {
  const normalizedMap = String(map || "").trim().toLowerCase();
  const normalizedType = String(type || "").trim().toLowerCase();

  if (normalizedType === "tdm") {
    return "/assets/tournaments/warehouse.webp";
  }

  const backgrounds = {
    GYJHYTU: "/assets/tournaments/livik.webp",
    CVGFDC5: "/assets/tournaments/livik.webp",
    KFHU41R: "/assets/tournaments/erangel.webp",
    LOIUJ77: "/assets/tournaments/Miramar.webp",
    ASDFG65: "/assets/tournaments/erangel.webp",
  };

  if (backgrounds[id]) return backgrounds[id];
  if (normalizedMap.includes("livik")) return "/assets/tournaments/livik.webp";
  if (normalizedMap.includes("erangel")) return "/assets/tournaments/erangel.webp";
  if (normalizedMap.includes("miramar")) return "/assets/tournaments/Miramar.webp";
  if (normalizedMap.includes("sanhok")) return mapSanhokTactical;
  if (normalizedMap.includes("vikendi")) return mapVikendiTactical;
  if (normalizedMap.includes("warehouse") || normalizedMap.includes("tdm")) {
    return "/assets/tournaments/warehouse.webp";
  }

  return "/assets/tournaments/erangel.webp";
};

/* ==========================================
   TOURNAMENT CARD COMPONENT
========================================== */

const TournamentCard = ({ t }) => {
  const tournamentId = String(t?.id || t?.tournament_id || "");
  const displayTournamentId = t?.tournamentId || t?.tournament_id || tournamentId;
  const tournamentDate = t?.date || "";
  const tournamentTime = t?.time || "";
  const tournamentName = t?.name || t?.tournament_name || "BGMI Tournament";
  const tournamentMode = t?.mode || t?.game_mode || "Classic";
  const tournamentType = t?.type || t?.match_type || "";
  const entryFee = t?.entryFee ?? t?.entry_fee ?? 0;
  const perKill = t?.perKill ?? t?.per_kill;
  const winnerPrize = t?.winnerPrize ?? t?.prizePool ?? t?.prize_pool;
  const teamType = t?.teamType || t?.team_type || "";

  const rawMax = Number(t?.totalSlots ?? t?.slots ?? 50);
  const fallbackMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 50;

  const [profileId] = useState(() => getProfileId());
  const key = makeKey(tournamentId, tournamentDate, tournamentTime, profileId);
  const [status, setStatus] = useState(() => statusCache.get(key) || null);

  useEffect(() => {
    if (!tournamentId) return undefined;

    const cachedStatus = statusCache.get(key);
    setStatus(cachedStatus || null);

    return subscribeStatus(
      {
        key,
        id: tournamentId,
        date: tournamentDate,
        time: tournamentTime,
        profileId,
        fallbackMax,
      },
      setStatus
    );
  }, [key, tournamentId, tournamentDate, tournamentTime, profileId, fallbackMax]);

  if (status?.deleted || deletedTournamentIds.has(tournamentId)) {
    return null;
  }

  const isInitialLoading = !status;
  const registeredSlots = status?.registered ?? 0;
  const maxSlots = status?.max ?? fallbackMax;
  const isJoined = Boolean(status?.joined);
  const isFull = status ? registeredSlots >= maxSlots : false;

  const filledPercent =
    maxSlots > 0
      ? Math.min(100, Math.round((registeredSlots / maxSlots) * 100))
      : 0;

  const mapBackground = getTournamentBackground(
    tournamentId,
    t?.map,
    tournamentType
  );

  const isTdm = String(tournamentType).toLowerCase() === "tdm";

  return (
    <motion.article
      className={`tour-card ${isTdm ? "tdm-card" : ""}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: "easeOut" }}
      whileHover={{ y: -3 }}
    >
      {/* Visual Map Header Banner */}
      <div
        className="tour-banner"
        style={{ backgroundImage: `url("${mapBackground}")` }}
      >
        <div className="tour-banner-overlay" />
        <div className="tour-banner-top">
          <span className="tour-mode-label">
            {tournamentMode}
            {teamType ? ` · ${teamType}` : ""}
          </span>
          {displayTournamentId && (
            <span className="tour-id-code ca-mono">#{displayTournamentId}</span>
          )}
        </div>

        <div className="tour-banner-bottom">
          <h3 className="tour-title">{tournamentName}</h3>
          {t?.map && (
            <span className="tour-map-line">
              <MapPin size={13} />
              <span>{t.map}</span>
            </span>
          )}
        </div>
      </div>

      {/* Body Metadata Grid (Zero-Pill Discipline) */}
      <div className="tour-body">
        <div className="tour-schedule-row">
          {tournamentDate && (
            <span className="tour-schedule-item">
              <Calendar size={14} />
              <span>{tournamentDate}</span>
            </span>
          )}
          <span className="tour-schedule-item">
            <Clock size={14} />
            <span>{tournamentTime || "Scheduled"}</span>
          </span>
        </div>

        <div className="tour-stats-grid">
          <div className="tour-stat-cell">
            <span className="tour-stat-label">Entry Fee</span>
            <strong className="tour-stat-value ca-mono">
              {Number(entryFee) === 0 ? "FREE" : `₹${entryFee}`}
            </strong>
          </div>

          {perKill !== undefined && perKill !== null && (
            <div className="tour-stat-cell">
              <span className="tour-stat-label">
                <Crosshair size={11} /> Per Kill
              </span>
              <strong className="tour-stat-value ca-mono">₹{perKill}</strong>
            </div>
          )}

          {winnerPrize !== undefined && winnerPrize !== null && (
            <div className="tour-stat-cell tour-stat-prize">
              <span className="tour-stat-label">
                <Trophy size={11} /> Prize Pool
              </span>
              <strong className="tour-stat-value ca-mono">₹{winnerPrize}</strong>
            </div>
          )}
        </div>

        {/* Footer: Slots & Action */}
        <div className="tour-footer">
          <div className="tour-slots-wrap">
            <div className="tour-slots-head">
              <span className="tour-slots-label">
                <Users size={13} />
                <span>Slots</span>
              </span>
              <span className={`live-slots ca-mono ${isFull ? "slots-full" : ""}`}>
                {isInitialLoading ? "Syncing..." : `${registeredSlots}/${maxSlots}`}
              </span>
            </div>

            <div
              className="slots-progress-track"
              role="progressbar"
              aria-valuenow={filledPercent}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-label="Tournament slots filled"
            >
              <div
                className={`slots-progress-fill ${isFull ? "full" : ""}`}
                style={{ width: isInitialLoading ? "0%" : `${filledPercent}%` }}
              />
            </div>
          </div>

          {isInitialLoading ? (
            <button type="button" className="btn-tour btn-loading" disabled>
              <Loader2 size={14} className="spin-icon" />
              <span>Checking</span>
            </button>
          ) : isFull ? (
            <button type="button" className="btn-tour btn-full" disabled>
              <XCircle size={14} />
              <span>Full</span>
            </button>
          ) : isJoined ? (
            <button type="button" className="btn-tour btn-joined" disabled>
              <CheckCircle2 size={14} />
              <span>Joined</span>
            </button>
          ) : (
            <Link to={`/tournaments/${tournamentId}`} className="btn-tour btn-active">
              <span>Join Lobby</span>
              <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      </div>
    </motion.article>
  );
};

export default memo(TournamentCard, (previous, next) => {
  if (previous.t === next.t) return true;
  try {
    return JSON.stringify(previous.t) === JSON.stringify(next.t);
  } catch {
    return false;
  }
});
