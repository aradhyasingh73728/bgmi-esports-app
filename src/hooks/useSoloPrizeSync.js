import { useState, useEffect, useCallback, useRef } from "react";
import { getAuthHeaders, getProfileId } from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import {
  getTournamentKeyId,
  getTournamentKeyIds,
  fetchSoloRealtimeSnapshot,
  fetchRegisterUserWalletBalance,
  resolveSoloDisplayState,
  calculateSoloPrizes,
  groupSoloRankPrizes,
  SOLO_FOOTNOTE,
} from "../utils/soloPrize";

const isLocalhost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "::1" ||
    window.location.hostname === "[::1]");

const USER_API = isLocalhost
  ? "http://localhost:5001"
  : "https://user-register-server-5001.onrender.com";

const JOIN_API = isLocalhost
  ? "http://localhost:5002"
  : "https://deposit-and-join-tournament-server-5002.onrender.com";

/* =========================================================
   SHARED WALLET BALANCE STORE (registeruser.wallet_balance)
   ========================================================= */

let cachedBalance = null;
let cachedProfileId = "";
let balanceInFlight = null;
let balanceListeners = new Set();
let balanceUnsub = null;
let balancePollTimer = null;

const notifyBalance = (val) => {
  balanceListeners.forEach((fn) => fn(val));
};

const fetchSharedWalletBalance = async (profileId) => {
  if (!profileId) {
    cachedBalance = null;
    cachedProfileId = "";
    notifyBalance(null);
    return null;
  }

  if (balanceInFlight && cachedProfileId === profileId) {
    return balanceInFlight;
  }

  cachedProfileId = profileId;
  balanceInFlight = (async () => {
    const supaBalance = await fetchRegisterUserWalletBalance(profileId);
    if (supaBalance !== null) {
      cachedBalance = supaBalance;
      try {
        localStorage.setItem("wallet_balance", String(supaBalance));
      } catch {
        // Ignore storage errors
      }
      notifyBalance(supaBalance);
      return supaBalance;
    }

    // Fallback to REST balance API when Supabase env vars are missing
    const encoded = encodeURIComponent(profileId);
    const headers = getAuthHeaders({ Accept: "application/json" });
    for (const base of [USER_API, JOIN_API]) {
      try {
        const res = await fetch(`${base}/api/my-balance?profileId=${encoded}`, {
          method: "GET",
          headers,
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          const raw = data?.wallet_balance ?? data?.balance;
          if (raw !== undefined && raw !== null && Number.isFinite(Number(raw))) {
            const val = Number(raw);
            cachedBalance = val;
            notifyBalance(val);
            return val;
          }
        }
      } catch {
        // Try next service
      }
    }

    return cachedBalance;
  })().finally(() => {
    balanceInFlight = null;
  });

  return balanceInFlight;
};

const handleWindowBalanceEvent = () => {
  const pid = getProfileId();
  if (pid) fetchSharedWalletBalance(pid);
};

const handleWindowStorageEvent = (e) => {
  if (e.key === "balanceUpdated" || e.key === "wallet_balance") {
    const pid = getProfileId();
    if (pid) fetchSharedWalletBalance(pid);
  }
};

const startBalanceStore = (profileId) => {
  if (!profileId) return;

  if (!balanceUnsub) {
    balanceUnsub = subscribeTableChanges({
      channelPrefix: "solo-wallet-bal",
      table: "registeruser",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 15000,
      onEvent: () => fetchSharedWalletBalance(profileId),
      onSync: (status) => {
        if (status === "poll" || status === "resumed" || status === "online") {
          fetchSharedWalletBalance(profileId);
        }
      },
    });
  }

  if (!balancePollTimer) {
    balancePollTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        const pid = getProfileId();
        if (pid) fetchSharedWalletBalance(pid);
      }
    }, 15000);
    window.addEventListener("balanceUpdate", handleWindowBalanceEvent);
    window.addEventListener("storage", handleWindowStorageEvent);
  }
};

const stopBalanceStoreIfIdle = () => {
  if (balanceListeners.size > 0) return;

  if (balanceUnsub) {
    balanceUnsub();
    balanceUnsub = null;
  }
  if (balancePollTimer) {
    clearInterval(balancePollTimer);
    balancePollTimer = null;
    window.removeEventListener("balanceUpdate", handleWindowBalanceEvent);
    window.removeEventListener("storage", handleWindowStorageEvent);
  }
};

/**
 * Subscribe to the logged-in player's `registeruser.wallet_balance`.
 */
export const useSharedWalletBalance = (enabled = true) => {
  const [profileId] = useState(() => getProfileId());
  const [walletBalance, setWalletBalance] = useState(() => {
    if (!enabled || !profileId) return null;
    if (cachedProfileId === profileId && cachedBalance !== null) {
      return cachedBalance;
    }
    return null;
  });

  useEffect(() => {
    if (!enabled || !profileId) {
      setWalletBalance(null);
      return undefined;
    }

    const listener = (val) => setWalletBalance(val);
    balanceListeners.add(listener);
    startBalanceStore(profileId);
    fetchSharedWalletBalance(profileId);

    return () => {
      balanceListeners.delete(listener);
      stopBalanceStoreIfIdle();
    };
  }, [enabled, profileId]);

  const refreshBalance = useCallback(async () => {
    if (!profileId) return null;
    return fetchSharedWalletBalance(profileId);
  }, [profileId]);

  return { profileId, walletBalance, refreshBalance };
};

/* =========================================================
   LIVE SOLO SESSION & PRIZE BREAKDOWN HOOK
   ========================================================= */

export const useSoloPrizeSession = ({
  tournament,
  enabled = false,
  fallbackPaidPlayers = 0,
}) => {
  const primaryId = getTournamentKeyId(tournament);
  const entryFee = Math.max(
    0,
    Number(tournament?.entryFee ?? tournament?.entry_fee ?? 0) || 0
  );
  const tDate = String(tournament?.date || tournament?.match_date || "");
  const tTime = String(tournament?.time || tournament?.match_time || "");
  const tMatchKey = String(tournament?.match_key || tournament?.matchKey || "");

  const [snapshot, setSnapshot] = useState({
    available: false,
    loaded: false,
    state: null,
  });

  const tournamentRef = useRef(tournament);
  tournamentRef.current = tournament;

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!enabled || !primaryId) return;
    const result = await fetchSoloRealtimeSnapshot(tournamentRef.current);
    if (!isMountedRef.current) return;
    setSnapshot({
      available: result.available,
      loaded: true,
      state: result.state,
    });
  }, [enabled, primaryId]);

  useEffect(() => {
    if (!enabled || !primaryId) return undefined;

    refresh();

    const ids = getTournamentKeyIds(tournamentRef.current);
    const unsubs = [];

    // Subscribe to both `tournament_joins` and `match_sessions` per tournament ID
    ids.forEach((tid) => {
      const safeTid = tid.replace(/[^a-zA-Z0-9_-]/g, "_");
      unsubs.push(
        subscribeTableChanges({
          channelPrefix: `solo-joins-${safeTid}`,
          table: "tournament_joins",
          filter: `tournament_id=eq.${tid}`,
          pollIntervalMs: 0,
          onEvent: () => refresh(),
          onSync: (status) => {
            if (status === "resumed" || status === "online") refresh();
          },
        })
      );

      unsubs.push(
        subscribeTableChanges({
          channelPrefix: `solo-sess-${safeTid}`,
          table: "match_sessions",
          filter: `tournament_id=eq.${tid}`,
          pollIntervalMs: 0,
          onEvent: () => refresh(),
          onSync: (status) => {
            if (status === "resumed" || status === "online") refresh();
          },
        })
      );
    });

    // 15-second fallback refresh
    const fallbackTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, 15000);

    return () => {
      clearInterval(fallbackTimer);
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // ignore cleanup error
        }
      });
    };
  }, [enabled, primaryId, tDate, tTime, tMatchKey, refresh]);

  // Build final Solo display state (Supabase snapshot if available, else live slot-count fallback)
  let soloState;
  if (!enabled) {
    soloState = null;
  } else if (snapshot.available && snapshot.state) {
    soloState = snapshot.state;
  } else {
    const safePlayers = Math.max(0, Math.floor(Number(fallbackPaidPlayers) || 0));
    const fallbackCalc = calculateSoloPrizes({
      paidPlayers: safePlayers,
      collection: safePlayers * entryFee,
    });
    soloState = {
      ...resolveSoloDisplayState({
        tournament,
        joins: [],
        matchSession: null,
      }),
      paidPlayers: fallbackCalc.paidPlayers,
      collection: fallbackCalc.collection,
      pool: fallbackCalc.pool,
      ranks: fallbackCalc.ranks,
      rankGroups: groupSoloRankPrizes(fallbackCalc.ranks),
      footnote: SOLO_FOOTNOTE,
    };
  }

  return {
    soloState,
    soloLoaded: snapshot.loaded,
    soloUsingSupabase: snapshot.available,
    refreshSolo: refresh,
  };
};
