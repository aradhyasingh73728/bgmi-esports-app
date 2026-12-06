// src/utils/notificationsApi.js
import { supabase, isSupabaseConfigured } from "../supabaseClient";
import { getAuthHeaders, getAuthToken } from "./security";
import { fetchTournamentApi } from "./tournamentApi";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "::1" ||
  window.location.hostname === "[::1]";

const DEPOSIT_JOIN_API = isLocalhost
  ? "http://localhost:5002"
  : "https://deposit-and-join-tournament-server-5002.onrender.com";

const WITHDRAW_API = isLocalhost
  ? "http://localhost:5003"
  : "https://withdraw-server-3.onrender.com";

const readIdsKey = (profileId) => `crimson_read_notifs_${profileId}`;

const getLocalReadIds = (profileId) => {
  if (!profileId) return new Set();
  try {
    const raw = localStorage.getItem(readIdsKey(profileId));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
};

const addLocalReadIds = (profileId, ids) => {
  if (!profileId || !ids?.length) return;
  try {
    const existing = getLocalReadIds(profileId);
    ids.forEach((id) => existing.add(String(id)));
    const trimmed = Array.from(existing).slice(-250);
    localStorage.setItem(readIdsKey(profileId), JSON.stringify(trimmed));
  } catch {
    // Ignore storage access errors
  }
};

const safeFetchJson = async (promise) => {
  try {
    const response = await promise;
    if (!response || !response.ok) return null;
    return await response.json().catch(() => null);
  } catch {
    return null;
  }
};

const toIsoDate = (...candidates) => {
  for (const val of candidates) {
    if (!val) continue;
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
};

/**
 * Fetches real notifications from Supabase (when configured) AND merges live
 * room credentials, deposit/withdraw status updates, and winning payouts from
 * the backend microservices so notifications always stay accurate and real.
 */
export const fetchMergedNotifications = async (profileId, { limit = 60 } = {}) => {
  if (!profileId) return [];

  const encodedProfileId = encodeURIComponent(profileId);
  const headers = getAuthHeaders({ Accept: "application/json" });
  const token = getAuthToken();
  const localReadIds = getLocalReadIds(profileId);

  const supabasePromise = isSupabaseConfigured
    ? supabase
        .from("notifications")
        .select("*")
        .eq("profile_id", profileId)
        .order("created_at", { ascending: false })
        .limit(limit)
        .then(({ data, error }) => (!error && Array.isArray(data) ? data : []))
        .catch(() => [])
    : Promise.resolve([]);

  const myMatchesPromise = safeFetchJson(
    fetch(`${DEPOSIT_JOIN_API}/api/my-matches?profileId=${encodedProfileId}`, {
      method: "GET",
      headers,
      cache: "no-store",
    })
  );

  const liveMatchesPromise = safeFetchJson(
    fetchTournamentApi(`/api/player/live-matches?profileId=${encodedProfileId}`, {
      method: "GET",
      headers,
    })
  );

  const depositsPromise = token
    ? safeFetchJson(
        fetch(`${DEPOSIT_JOIN_API}/api/deposits?profileId=${encodedProfileId}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          cache: "no-store",
        })
      )
    : Promise.resolve(null);

  const withdrawsPromise = safeFetchJson(
    fetch(`${WITHDRAW_API}/api/withdraw-history?profileId=${encodedProfileId}`, {
      method: "GET",
      headers,
      cache: "no-store",
    })
  );

  const winningsPromise = safeFetchJson(
    fetchTournamentApi(`/api/my-winning-history?profileId=${encodedProfileId}`, {
      method: "GET",
      headers,
    })
  );

  const [
    supaRows,
    myMatchesData,
    liveMatchesData,
    depositsData,
    withdrawsData,
    winningsData,
  ] = await Promise.all([
    supabasePromise,
    myMatchesPromise,
    liveMatchesPromise,
    depositsPromise,
    withdrawsPromise,
    winningsPromise,
  ]);

  const merged = [];
  const seenIds = new Set();
  const seenRoomKeys = new Set();

  supaRows.forEach((row) => {
    if (!row || !row.id) return;
    const idStr = String(row.id);
    seenIds.add(idStr);
    if (row.room_id) {
      seenRoomKeys.add(String(row.room_id).trim());
    }
    merged.push({
      ...row,
      source: "supabase",
      is_read: Boolean(row.is_read) || localReadIds.has(idStr),
    });
  });

  // 1) Room ID & Password notifications from joined & live matches (5002 & 5005)
  const allMatchSources = [
    ...(Array.isArray(myMatchesData?.matches) ? myMatchesData.matches : []),
    ...(Array.isArray(liveMatchesData?.matches) ? liveMatchesData.matches : []),
  ];

  allMatchSources.forEach((match) => {
    const roomId = String(match?.room_id ?? match?.roomId ?? "").trim();
    const roomPassword = String(
      match?.room_password ?? match?.roomPassword ?? ""
    ).trim();

    if (!roomId && !roomPassword) return;
    if (roomId && seenRoomKeys.has(roomId)) return;

    const tournamentId = String(
      match?.tournament_id ?? match?.tournamentId ?? match?.id ?? "match"
    ).trim();
    const tournamentName =
      match?.tournament_name || match?.tournamentName || match?.name || "BGMI Match";
    const dedupRoomKey = roomId || `${tournamentId}:${roomPassword}`;
    if (seenRoomKeys.has(dedupRoomKey)) return;
    seenRoomKeys.add(dedupRoomKey);

    const synthId = `api-room-${tournamentId}-${roomId || roomPassword}`;
    if (seenIds.has(synthId)) return;
    seenIds.add(synthId);

    const mapName = match?.map ? `${match.map} · ` : "";
    const schedule = [match?.date, match?.time].filter(Boolean).join(" ");

    merged.push({
      id: synthId,
      profile_id: profileId,
      title: `Room Details Ready · ${tournamentName}`,
      message: `${mapName}${schedule ? `${schedule} — ` : ""}Join your custom lobby using the credentials below.`,
      room_id: roomId,
      room_password: roomPassword,
      tournament_id: tournamentId,
      created_at: toIsoDate(
        match?.room_updated_at,
        match?.updated_at,
        match?.joined_at,
        match?.created_at
      ),
      is_read: localReadIds.has(synthId),
      source: "api",
    });
  });

  // 2) Deposit status updates from 5002
  const deposits = Array.isArray(depositsData?.deposits)
    ? depositsData.deposits
    : [];
  deposits.slice(0, 15).forEach((dep) => {
    const status = String(dep?.status || "").toLowerCase();
    if (status !== "approved" && status !== "rejected") return;
    if (String(dep?.profile_id || "").trim() !== String(profileId).trim()) return;

    const depKey = dep?.id || dep?.deposit_id || dep?.utr;
    const synthId = `api-deposit-${depKey}-${status}`;
    if (seenIds.has(synthId)) return;

    const alreadyInSupa = supaRows.some((r) =>
      String(r?.message || "").includes(String(dep?.utr || depKey || "__none__"))
    );
    if (alreadyInSupa) return;

    seenIds.add(synthId);
    const amount = Number(dep?.amount || 0);
    merged.push({
      id: synthId,
      profile_id: profileId,
      title: status === "approved" ? "Deposit Approved" : "Deposit Rejected",
      message:
        status === "approved"
          ? `₹${amount.toLocaleString("en-IN")} has been credited to your wallet${dep?.utr ? ` (UTR: ${dep.utr})` : ""}.`
          : `Your deposit request of ₹${amount.toLocaleString("en-IN")} was rejected${dep?.utr ? ` (UTR: ${dep.utr})` : ""}.`,
      created_at: toIsoDate(dep?.updated_at, dep?.date, dep?.created_at),
      is_read: localReadIds.has(synthId),
      source: "api",
    });
  });

  // 3) Withdraw status updates from 5003
  const withdraws = Array.isArray(withdrawsData?.withdraws)
    ? withdrawsData.withdraws
    : [];
  withdraws.slice(0, 15).forEach((wd) => {
    const status = String(wd?.status || "").toLowerCase();
    if (status !== "approved" && status !== "paid" && status !== "rejected") return;

    const wdKey = wd?.id || wd?.withdraw_id;
    const synthId = `api-withdraw-${wdKey}-${status}`;
    if (seenIds.has(synthId)) return;

    const alreadyInSupa = supaRows.some((r) =>
      String(r?.message || "").includes(String(wdKey || "__none__"))
    );
    if (alreadyInSupa) return;

    seenIds.add(synthId);
    const amount = Number(wd?.amount || 0);
    merged.push({
      id: synthId,
      profile_id: profileId,
      title:
        status === "rejected"
          ? "Withdrawal Rejected"
          : "Withdrawal Processed",
      message:
        status === "rejected"
          ? `Withdrawal request of ₹${amount.toLocaleString("en-IN")} was rejected and refunded.`
          : `₹${amount.toLocaleString("en-IN")} payout has been ${status}.`,
      created_at: toIsoDate(wd?.updated_at, wd?.created_at),
      is_read: localReadIds.has(synthId),
      source: "api",
    });
  });

  // 4) Winning payouts from 5005
  const winnings = Array.isArray(winningsData)
    ? winningsData
    : Array.isArray(winningsData?.history)
    ? winningsData.history
    : Array.isArray(winningsData?.data)
    ? winningsData.data
    : [];

  winnings.slice(0, 15).forEach((win) => {
    const prize = Number(
      win?.total_winning ?? win?.winner_prize ?? win?.totalWinning ?? 0
    );
    if (prize <= 0) return;

    const winKey = win?.id || win?.result_id || win?.tournament_id;
    const synthId = `api-win-${winKey}`;
    if (seenIds.has(synthId)) return;

    const tName = win?.tournament_name || win?.name || "Tournament";
    const alreadyInSupa = supaRows.some((r) =>
      String(r?.title || "").toLowerCase().includes("win") &&
      String(r?.message || "").includes(tName)
    );
    if (alreadyInSupa) return;

    seenIds.add(synthId);
    merged.push({
      id: synthId,
      profile_id: profileId,
      title: `Prize Credited · ${tName}`,
      message: `Rank #${win?.rank_position || "—"} with ${win?.kills ?? 0} kills — ₹${prize.toFixed(0)} winning recorded.`,
      created_at: toIsoDate(win?.created_at, win?.tournament_date, win?.date),
      is_read: localReadIds.has(synthId),
      source: "api",
    });
  });

  merged.sort(
    (a, b) =>
      new Date(b?.created_at || 0).getTime() -
      new Date(a?.created_at || 0).getTime()
  );

  return merged.slice(0, limit);
};

export const markNotificationsAsRead = async (profileId, itemsToMark = []) => {
  if (!profileId || !itemsToMark.length) return;

  const supaIds = [];
  const apiIds = [];

  itemsToMark.forEach((item) => {
    if (!item || item.is_read) return;
    if (item.source === "supabase" || !String(item.id).startsWith("api-")) {
      supaIds.push(item.id);
    } else {
      apiIds.push(item.id);
    }
  });

  if (apiIds.length > 0) {
    addLocalReadIds(profileId, apiIds);
  }

  if (supaIds.length > 0 && isSupabaseConfigured) {
    try {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("profile_id", profileId)
        .in("id", supaIds);
    } catch {
      // Fall back to local read state if Supabase write fails
      addLocalReadIds(profileId, supaIds);
    }
  } else if (supaIds.length > 0) {
    addLocalReadIds(profileId, supaIds);
  }
};
