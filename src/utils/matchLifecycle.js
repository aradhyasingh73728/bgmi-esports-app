import { supabase, isSupabaseConfigured } from "../supabaseClient";

const normalizeToken = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

const normalizeDate = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  return raw.slice(0, 10);
};

const normalizeTime = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const match = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!match) return raw.toLowerCase();
  const hh = match[1].padStart(2, "0");
  const mm = match[2];
  return `${hh}:${mm}`;
};

export const COMPLETED_TOURNAMENT_STATUSES = new Set([
  "completed",
  "finished",
  "ended",
  "closed",
  "settled",
  "cancelled",
  "canceled",
  "cancelledrefunded",
  "refunded",
  "payoutcompleted",
  "payoutcomplete",
  "resultspublished",
  "paid",
]);

export const UPCOMING_OPEN_STATUSES = new Set([
  "upcoming",
  "published",
  "open",
  "registrationopen",
  "scheduled",
  "active",
]);

export const COMPLETED_SESSION_STATUSES = new Set([
  "paid",
  "completed",
  "cancelledrefunded",
  "cancelled",
  "refunded",
]);

export const COMPLETED_JOIN_STATUSES = new Set([
  "paid",
  "completed",
  "refunded",
  "cancelled",
]);

export const getNormalizedMatchId = (item) =>
  String(item?.tournament_id ?? item?.tournamentId ?? item?.id ?? "").trim();

export const buildNormalizedMatchKey = (item) => {
  const rawKey = String(item?.match_key ?? item?.matchKey ?? "").trim();
  if (rawKey) {
    const parts = rawKey.split("|");
    if (parts.length >= 3) {
      return `${parts[0].trim()}|${normalizeDate(parts[1])}|${normalizeTime(parts[2])}`.toLowerCase();
    }
    return rawKey.toLowerCase();
  }

  const tid = getNormalizedMatchId(item);
  const date = normalizeDate(item?.date ?? item?.match_date ?? item?.tournament_date);
  const time = normalizeTime(item?.time ?? item?.match_time ?? item?.tournament_time);
  if (tid && date && time) {
    return `${tid}|${date}|${time}`.toLowerCase();
  }
  return "";
};

/**
 * Return true if a tournament status belongs on Home / Tournaments listing.
 * Live, completed, and cancelled tournaments are hidden from the upcoming listing.
 */
export const isUpcomingOpenTournament = (tournament) => {
  if (!tournament || typeof tournament !== "object") return false;
  const status = normalizeToken(
    tournament.tournament_status || tournament.status || ""
  );
  if (!status) return true;
  return UPCOMING_OPEN_STATUSES.has(status);
};

/**
 * Return true if a match record (from My Matches or Live Matches) is already
 * completed, paid out, cancelled, or refunded — and must therefore be hidden
 * from active views (`My Matches` and `Live Matches` tab).
 */
export const isMatchCompletedOrSettled = (
  match,
  {
    completedTournamentIds = new Set(),
    completedMatchKeys = new Set(),
    isLiveView = false,
  } = {}
) => {
  if (!match || typeof match !== "object") return true;

  // Check explicit tournament / session / payout status fields
  const tournamentStatus = normalizeToken(
    match.tournament_status ?? match.tournamentStatus ?? match.match_status ?? ""
  );
  if (tournamentStatus && COMPLETED_TOURNAMENT_STATUSES.has(tournamentStatus)) {
    return true;
  }

  const sessionStatus = normalizeToken(
    match.session_status ?? match.sessionStatus ?? ""
  );
  if (sessionStatus && COMPLETED_SESSION_STATUSES.has(sessionStatus)) {
    return true;
  }

  const payoutStatus = normalizeToken(
    match.payout_status ?? match.payoutStatus ?? ""
  );
  if (payoutStatus && COMPLETED_JOIN_STATUSES.has(payoutStatus)) {
    return true;
  }

  const rowStatus = normalizeToken(match.status ?? "");
  if (
    rowStatus &&
    (COMPLETED_TOURNAMENT_STATUSES.has(rowStatus) ||
      (!isLiveView && COMPLETED_JOIN_STATUSES.has(rowStatus)))
  ) {
    return true;
  }

  if (
    match.refunded_at !== null &&
    match.refunded_at !== undefined &&
    String(match.refunded_at).trim() !== ""
  ) {
    return true;
  }

  // Check boolean flags if provided by API
  if (
    match.is_completed === true ||
    match.completed === true ||
    match.is_paid === true ||
    match.is_cancelled === true
  ) {
    return true;
  }

  // Cross-check against completed session keys (`tournament_id|date|time`)
  const key = buildNormalizedMatchKey(match);
  if (key && completedMatchKeys.has(key)) {
    return true;
  }

  // Cross-check against completed tournament IDs
  const tid = getNormalizedMatchId(match).toLowerCase();
  if (tid && completedTournamentIds.has(tid)) {
    return true;
  }

  return false;
};

/**
 * Build lookup sets of completed tournament IDs & match session keys from:
 * 1) `/api/player/match-history` response array
 * 2) Optional Supabase `match_sessions` & `create_tournament` queries (when configured)
 */
export const buildCompletedLookupSets = ({
  historyMatches = [],
  sessions = [],
  tournaments = [],
} = {}) => {
  const completedTournamentIds = new Set();
  const completedMatchKeys = new Set();

  (Array.isArray(historyMatches) ? historyMatches : []).forEach((m) => {
    const key = buildNormalizedMatchKey(m);
    const tid = getNormalizedMatchId(m).toLowerCase();
    if (key) {
      completedMatchKeys.add(key);
    } else if (tid) {
      completedTournamentIds.add(tid);
    }
    // Also mark tournamentId completed when tournament itself is flagged completed/cancelled
    const status = normalizeToken(m?.tournament_status ?? m?.status ?? "");
    if (tid && COMPLETED_TOURNAMENT_STATUSES.has(status)) {
      completedTournamentIds.add(tid);
    }
  });

  (Array.isArray(sessions) ? sessions : []).forEach((s) => {
    const status = normalizeToken(s?.status ?? "");
    if (!COMPLETED_SESSION_STATUSES.has(status)) return;
    const key = buildNormalizedMatchKey(s);
    if (key) completedMatchKeys.add(key);
  });

  (Array.isArray(tournaments) ? tournaments : []).forEach((t) => {
    const status = normalizeToken(t?.tournament_status ?? t?.status ?? "");
    if (!COMPLETED_TOURNAMENT_STATUSES.has(status)) return;
    const tid = getNormalizedMatchId(t).toLowerCase();
    if (tid) completedTournamentIds.add(tid);
  });

  return { completedTournamentIds, completedMatchKeys };
};

/**
 * Query Supabase for any completed/paid/cancelled `match_sessions` and `create_tournament`
 * rows matching a set of tournament IDs. Gracefully returns empty arrays when unconfigured.
 */
export const fetchCompletedStatusRowsFromSupabase = async (tournamentIds = []) => {
  if (!isSupabaseConfigured) {
    return {
      sessions: [],
      tournaments: [],
      existingTournamentIds: new Set(),
      tournamentsQueryOk: false,
    };
  }

  const cleanIds = Array.from(
    new Set(
      (Array.isArray(tournamentIds) ? tournamentIds : [])
        .map((id) => String(id ?? "").trim())
        .filter(Boolean)
    )
  );

  if (cleanIds.length === 0) {
    return {
      sessions: [],
      tournaments: [],
      existingTournamentIds: new Set(),
      tournamentsQueryOk: false,
    };
  }

  const [sessionsRes, tournamentsRes] = await Promise.allSettled([
    supabase
      .from("match_sessions")
      .select("tournament_id,match_key,status")
      .in("tournament_id", cleanIds),
    supabase
      .from("create_tournament")
      .select("tournament_id,status,tournament_status")
      .in("tournament_id", cleanIds),
  ]);

  const sessions =
    sessionsRes.status === "fulfilled" &&
    !sessionsRes.value?.error &&
    Array.isArray(sessionsRes.value?.data)
      ? sessionsRes.value.data
      : [];

  const tournamentsQueryOk =
    tournamentsRes.status === "fulfilled" &&
    !tournamentsRes.value?.error &&
    Array.isArray(tournamentsRes.value?.data);

  const tournaments = tournamentsQueryOk ? tournamentsRes.value.data : [];

  const existingTournamentIds = new Set(
    tournaments
      .map((t) => getNormalizedMatchId(t).toLowerCase())
      .filter(Boolean)
  );

  return { sessions, tournaments, existingTournamentIds, tournamentsQueryOk };
};

/**
 * Remove match records whose tournament no longer exists in `create_tournament`.
 * Safe no-op when `tournamentsQueryOk` is false (e.g. Supabase offline/unconfigured).
 */
export const filterOutDeletedTournaments = (
  matches = [],
  { existingTournamentIds = new Set(), tournamentsQueryOk = false } = {}
) => {
  const list = Array.isArray(matches) ? matches : [];
  if (!tournamentsQueryOk) return list;
  return list.filter((m) => {
    const tid = getNormalizedMatchId(m).toLowerCase();
    if (!tid) return true;
    return existingTournamentIds.has(tid);
  });
};
