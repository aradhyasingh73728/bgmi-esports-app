import { supabase, isSupabaseConfigured } from "../supabaseClient";

export const SOLO_RANK_WEIGHTS = Object.freeze([200, 100, 50, 7, 7, 7, 7, 7, 7, 7]);

export const SOLO_SHARE_BASE = 600;

export const SOLO_FOOTNOTE =
  "Prize pool updates in real time as players join. Ranks 11 and below receive ₹0.";

export const SOLO_CANCELLED_BADGE = "Session Cancelled & Refunded";

const EXCLUDED_JOIN_STATUSES = new Set(["rejected", "refunded", "cancelled"]);
const EXCLUDED_PAYMENT_STATUSES = new Set([
  "refunded",
  "unpaid",
  "failed",
  "pending",
]);

/**
 * Normalize ID string safely.
 */
const cleanStr = (value) => String(value ?? "").trim();

/**
 * Return primary tournament ID supporting both `tournament_id` and `id`.
 */
export const getTournamentKeyId = (tournament) => {
  if (!tournament || typeof tournament !== "object") return "";
  return cleanStr(tournament.tournament_id) || cleanStr(tournament.id);
};

/**
 * Return all distinct identifier strings (`tournament_id` and `id`) for lookup.
 */
export const getTournamentKeyIds = (tournament) => {
  if (!tournament || typeof tournament !== "object") return [];
  const ids = [cleanStr(tournament.tournament_id), cleanStr(tournament.id)].filter(
    Boolean
  );
  return Array.from(new Set(ids));
};

/**
 * Strictly detect Solo Classic tournaments only.
 * Excludes Duo, Squad, TDM, 1v1, 2v2, 4v4, and Warehouse matches.
 */
export const isSoloClassicTournament = (tournament) => {
  if (!tournament || typeof tournament !== "object") return false;

  const mode = cleanStr(tournament.mode || tournament.game_mode).toLowerCase();
  const type = cleanStr(tournament.type || tournament.match_type).toLowerCase();
  const teamType = cleanStr(
    tournament.teamType || tournament.team_type
  ).toLowerCase();
  const name = cleanStr(
    tournament.name || tournament.tournament_name
  ).toLowerCase();
  const combined = `${mode} ${type} ${teamType} ${name}`;

  if (/\b(tdm|1v1|2v2|4v4|warehouse|duo|squad)\b/i.test(combined)) {
    return false;
  }

  const hasSolo =
    /\bsolo\b/i.test(mode) ||
    /\bsolo\b/i.test(type) ||
    /\bsolo\b/i.test(teamType);

  if (!hasSolo) return false;

  if (type && /\b(arena|gun\s*game|sniper\s*training|war)\b/i.test(type)) {
    return false;
  }

  return true;
};

/**
 * Determine whether a `tournament_joins` row counts as a valid paid join.
 */
export const isPaidValidJoin = (row) => {
  if (!row || typeof row !== "object") return false;

  if (row.refunded_at !== null && row.refunded_at !== undefined && cleanStr(row.refunded_at) !== "") {
    return false;
  }

  const status = cleanStr(row.status).toLowerCase();
  if (status && EXCLUDED_JOIN_STATUSES.has(status)) {
    return false;
  }

  const paymentStatus = cleanStr(row.payment_status).toLowerCase();
  if (paymentStatus && EXCLUDED_PAYMENT_STATUSES.has(paymentStatus)) {
    return false;
  }

  return true;
};

/**
 * Compute exact Solo dynamic prize pool, rank breakdown, and admin commission.
 *
 * Calibrated from the exact example: ₹20 entry × 30 players = ₹600 collection:
 *   #1 = ₹200 (200/600), #2 = ₹100 (100/600), #3 = ₹50 (50/600),
 *   #4–10 = ₹7 each (7/600 each, total ₹49).
 *   Total paid = ₹399, Admin commission = collection - totalPaid = ₹201.
 *
 * For any session with `paidPlayers` and `collection`:
 *   used = SOLO_RANK_WEIGHTS.slice(0, min(10, paidPlayers))
 *   prize(rank) = floor(collection * used[rank - 1] / 600)
 *   pool = sum(prizes)
 *   commission = collection - pool
 */
export const calculateSoloPrizes = ({ paidPlayers = 0, collection = 0 }) => {
  const safePlayers = Math.max(0, Math.floor(Number(paidPlayers) || 0));
  const safeCollection = Math.max(0, Number(collection) || 0);

  const usedCount = Math.min(SOLO_RANK_WEIGHTS.length, safePlayers);
  const used = SOLO_RANK_WEIGHTS.slice(0, usedCount);
  const totalWeight = used.reduce((sum, w) => sum + w, 0);

  const ranks = used.map((weight, index) => ({
    rank: index + 1,
    weight,
    amount: Math.floor((safeCollection * weight) / SOLO_SHARE_BASE),
  }));

  const sumPrizes = ranks.reduce((sum, r) => sum + r.amount, 0);
  const commission = Math.max(0, safeCollection - sumPrizes);

  const getPrizeForRank = (rank) => {
    const numRank = Math.floor(Number(rank) || 0);
    if (numRank < 1 || numRank > ranks.length) return 0;
    return ranks[numRank - 1].amount;
  };

  return {
    paidPlayers: safePlayers,
    collection: safeCollection,
    pool: sumPrizes,
    sumPrizes,
    commission,
    usedCount,
    usedWeights: used,
    totalWeight,
    ranks,
    getPrizeForRank,
  };
};

/**
 * Build compact grouped rank tiers for tight card layouts (e.g. Rank 1, 2, 3, 4-10).
 */
export const groupSoloRankPrizes = (ranks = []) => {
  if (!Array.isArray(ranks) || ranks.length === 0) return [];

  const groups = [];
  ranks.forEach((entry) => {
    if (entry.rank <= 3) {
      groups.push({
        label: `#${entry.rank}`,
        startRank: entry.rank,
        endRank: entry.rank,
        amount: entry.amount,
      });
    } else if (groups.length > 0 && groups[groups.length - 1].startRank >= 4) {
      groups[groups.length - 1].endRank = entry.rank;
      groups[groups.length - 1].label =
        groups[groups.length - 1].startRank === entry.rank
          ? `#${entry.rank}`
          : `#${groups[groups.length - 1].startRank}–${entry.rank}`;
    } else {
      groups.push({
        label: `#${entry.rank}`,
        startRank: entry.rank,
        endRank: entry.rank,
        amount: entry.amount,
      });
    }
  });

  return groups;
};

/**
 * Match a session/join row against tournament date/time when present.
 */
const matchesSessionDateTime = (row, tournamentDate, tournamentTime) => {
  const tDate = cleanStr(tournamentDate);
  const tTime = cleanStr(tournamentTime).toLowerCase();
  const rDate = cleanStr(row?.date || row?.match_date);
  const rTime = cleanStr(row?.time || row?.match_time).toLowerCase();

  if (tDate && rDate && rDate !== tDate) return false;
  if (tTime && rTime && rTime !== tTime) return false;
  return true;
};

/**
 * Summarize valid paid joins from `tournament_joins` rows.
 */
export const summarizeSoloJoins = (rows = [], tournament = {}) => {
  const fallbackEntryFee = Math.max(
    0,
    Number(tournament?.entryFee ?? tournament?.entry_fee ?? 0) || 0
  );
  const tDate = tournament?.date || tournament?.match_date || "";
  const tTime = tournament?.time || tournament?.match_time || "";

  let paidPlayers = 0;
  let collection = 0;

  (Array.isArray(rows) ? rows : []).forEach((row) => {
    if (!matchesSessionDateTime(row, tDate, tTime)) return;
    if (!isPaidValidJoin(row)) return;

    const rawPaid = row.entry_fee_paid;
    const hasExplicitPaid =
      rawPaid !== undefined &&
      rawPaid !== null &&
      cleanStr(rawPaid) !== "" &&
      Number.isFinite(Number(rawPaid));

    const feePaid = hasExplicitPaid
      ? Math.max(0, Number(rawPaid))
      : fallbackEntryFee;

    paidPlayers += 1;
    collection += feePaid;
  });

  return { paidPlayers, collection };
};

/**
 * Select the most relevant `match_sessions` row for a tournament session.
 */
export const pickMatchSession = (sessions = [], tournament = {}) => {
  if (!Array.isArray(sessions) || sessions.length === 0) return null;

  const targetMatchKey = cleanStr(tournament?.match_key || tournament?.matchKey);
  if (targetMatchKey) {
    const exact = sessions.find(
      (s) => cleanStr(s?.match_key || s?.matchKey) === targetMatchKey
    );
    if (exact) return exact;
  }

  const tDate = cleanStr(tournament?.date || tournament?.match_date);
  const tTime = cleanStr(tournament?.time || tournament?.match_time);

  if (tDate || tTime) {
    const matched = sessions.filter((s) =>
      matchesSessionDateTime(s, tDate, tTime)
    );
    if (matched.length > 0) {
      return [...matched].sort(
        (a, b) =>
          new Date(b.updated_at || b.frozen_at || b.created_at || 0).getTime() -
          new Date(a.updated_at || a.frozen_at || a.created_at || 0).getTime()
      )[0];
    }
  }

  return [...sessions].sort(
    (a, b) =>
      new Date(b.updated_at || b.frozen_at || b.created_at || 0).getTime() -
      new Date(a.updated_at || a.frozen_at || a.created_at || 0).getTime()
  )[0];
};

/**
 * Resolve final Solo Classic display state from live joins and optional `match_sessions` row.
 */
export const resolveSoloDisplayState = ({
  tournament = {},
  joins = [],
  matchSession = null,
}) => {
  const entryFee = Math.max(
    0,
    Number(tournament?.entryFee ?? tournament?.entry_fee ?? 0) || 0
  );
  const session =
    matchSession && typeof matchSession === "object" ? matchSession : null;
  const sessionStatus = cleanStr(session?.status).toLowerCase();

  if (sessionStatus === "cancelled_refunded") {
    return {
      entryFee,
      paidPlayers: 0,
      collection: 0,
      pool: 0,
      sumPrizes: 0,
      commission: 0,
      ranks: [],
      rankGroups: [],
      isFrozen: false,
      isCancelledRefunded: true,
      sessionStatus,
      matchSession: session,
      footnote: SOLO_FOOTNOTE,
    };
  }

  const isFrozen = Boolean(session?.frozen_at);
  let paidPlayers = 0;
  let collection = 0;

  if (
    isFrozen &&
    (session.frozen_player_count !== undefined &&
      session.frozen_player_count !== null) &&
    (session.frozen_collection !== undefined &&
      session.frozen_collection !== null)
  ) {
    paidPlayers = Math.max(0, Math.floor(Number(session.frozen_player_count) || 0));
    collection = Math.max(0, Number(session.frozen_collection) || 0);
  } else {
    const liveSummary = summarizeSoloJoins(joins, tournament);
    paidPlayers = liveSummary.paidPlayers;
    collection = liveSummary.collection;
  }

  const calc = calculateSoloPrizes({ paidPlayers, collection });

  return {
    entryFee,
    paidPlayers: calc.paidPlayers,
    collection: calc.collection,
    pool: calc.pool,
    sumPrizes: calc.sumPrizes,
    commission: calc.commission,
    ranks: calc.ranks,
    rankGroups: groupSoloRankPrizes(calc.ranks),
    isFrozen,
    isCancelledRefunded: false,
    sessionStatus,
    matchSession: session,
    footnote: SOLO_FOOTNOTE,
  };
};

/**
 * Fetch live Solo snapshot (`tournament_joins` + `match_sessions`) from Supabase.
 * Returns `{ available: false }` gracefully when Supabase env vars are missing.
 */
export const fetchSoloRealtimeSnapshot = async (tournament) => {
  if (!isSupabaseConfigured) {
    return {
      available: false,
      joins: [],
      matchSession: null,
      state: resolveSoloDisplayState({
        tournament,
        joins: [],
        matchSession: null,
      }),
    };
  }

  const ids = getTournamentKeyIds(tournament);
  if (ids.length === 0) {
    return {
      available: false,
      joins: [],
      matchSession: null,
      state: resolveSoloDisplayState({
        tournament,
        joins: [],
        matchSession: null,
      }),
    };
  }

  const applyIdFilter = (query) =>
    ids.length === 1
      ? query.eq("tournament_id", ids[0])
      : query.in("tournament_id", ids);

  const joinsQuery = applyIdFilter(
    supabase.from("tournament_joins").select("*")
  );
  const sessionsQuery = applyIdFilter(
    supabase.from("match_sessions").select("*")
  );

  const [joinsRes, sessionsRes] = await Promise.allSettled([
    joinsQuery,
    sessionsQuery,
  ]);

  const joins =
    joinsRes.status === "fulfilled" &&
    !joinsRes.value?.error &&
    Array.isArray(joinsRes.value?.data)
      ? joinsRes.value.data
      : [];

  const sessions =
    sessionsRes.status === "fulfilled" &&
    !sessionsRes.value?.error &&
    Array.isArray(sessionsRes.value?.data)
      ? sessionsRes.value.data
      : [];

  const joinsOk =
    joinsRes.status === "fulfilled" && !joinsRes.value?.error;
  const sessionsOk =
    sessionsRes.status === "fulfilled" && !sessionsRes.value?.error;

  const matchSession = pickMatchSession(sessions, tournament);

  return {
    available: joinsOk || sessionsOk,
    joins,
    matchSession,
    state: resolveSoloDisplayState({
      tournament,
      joins,
      matchSession,
    }),
  };
};

/**
 * Fetch logged-in user's wallet balance from `registeruser.wallet_balance`.
 * Falls back to `registeruser.balance` only if `wallet_balance` is unavailable.
 * Returns `null` when Supabase is unconfigured or query fails.
 */
export const fetchRegisterUserWalletBalance = async (profileId) => {
  const cleanId = cleanStr(profileId);
  if (!isSupabaseConfigured || !cleanId) return null;

  try {
    const { data, error } = await supabase
      .from("registeruser")
      .select("wallet_balance")
      .eq("profile_id", cleanId)
      .maybeSingle();

    if (!error && data && data.wallet_balance !== undefined && data.wallet_balance !== null) {
      const value = Number(data.wallet_balance);
      if (Number.isFinite(value)) return value;
    }

    // Legacy column fallback only when `wallet_balance` is absent or errored
    const fallback = await supabase
      .from("registeruser")
      .select("balance")
      .eq("profile_id", cleanId)
      .maybeSingle();

    if (
      !fallback.error &&
      fallback.data &&
      fallback.data.balance !== undefined &&
      fallback.data.balance !== null
    ) {
      const value = Number(fallback.data.balance);
      if (Number.isFinite(value)) return value;
    }

    return null;
  } catch {
    return null;
  }
};

/**
 * Fetch Solo prize credit & refund entries from `public.wallet_ledger`.
 */
export const fetchSoloWalletLedger = async (profileId, limit = 50) => {
  const cleanId = cleanStr(profileId);
  if (!isSupabaseConfigured || !cleanId) {
    return { available: false, entries: [], error: null };
  }

  try {
    const { data, error } = await supabase
      .from("wallet_ledger")
      .select("*")
      .eq("profile_id", cleanId)
      .in("entry_type", ["solo_prize", "solo_refund"])
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      return { available: false, entries: [], error: error.message || "Unable to load ledger." };
    }

    return {
      available: true,
      entries: Array.isArray(data) ? data : [],
      error: null,
    };
  } catch (err) {
    return {
      available: false,
      entries: [],
      error: err?.message || "Unable to load ledger.",
    };
  }
};
