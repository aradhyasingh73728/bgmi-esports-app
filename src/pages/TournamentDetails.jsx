import { useParams, useNavigate, Link } from "react-router-dom";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  ArrowLeft,
  Coins,
  Wallet,
  Trophy,
  Users,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Gamepad2,
  Hash,
  Loader2,
  Lock,
  Ban,
} from "lucide-react";
import {
  getStoredSession,
  getAuthHeaders,
  validateBgmiId,
} from "../utils/security";
import { useToast } from "../context/ToastContext";
import { fetchTournamentApi } from "../utils/tournamentApi";
import { subscribeTableChanges } from "../utils/realtimeSync";
import {
  isSoloClassicTournament,
  calculateSoloPrizes,
  fetchRegisterUserWalletBalance,
  SOLO_CANCELLED_BADGE,
  SOLO_FOOTNOTE,
} from "../utils/soloPrize";
import { useSoloPrizeSession } from "../hooks/useSoloPrizeSync";
import "./TournamentDetails.css";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "::1" ||
  window.location.hostname === "[::1]";

const JOIN_API = isLocalhost
  ? "http://localhost:5002"
  : "https://deposit-and-join-tournament-server-5002.onrender.com";

const USER_API = isLocalhost
  ? "http://localhost:5001"
  : "https://user-register-server-5001.onrender.com";

const HOME_CACHE_KEY = "bgmi_home_tournaments_v1";

const getJson = async (response) => {
  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  if (!response.ok) {
    throw new Error(data?.error || data?.message || `HTTP ${response.status}`);
  }
  return data;
};

const normalizeTournament = (item) => {
  if (!item) return null;
  return {
    ...item,
    id: item.id || item.tournament_id,
    name: item.name || item.tournament_name || "Untitled Tournament",
    mode: item.mode || item.game_mode || "Solo",
    type: item.type || item.match_type || "Classic",
    map: item.map || item.map_name || item.tournament_map || "Erangel",
    rulesShort:
      item.rulesShort || item.description || item.rules || item.match_type || "",
    entryFee: Number(item.entryFee ?? item.entry_fee ?? 0),
    prizePool: Number(item.prizePool ?? item.prize_pool ?? 0),
    perKill: Number(item.perKill ?? item.per_kill ?? 0),
    maxSlots: Number(
      item.maxSlots ?? item.totalSlots ?? item.total_slots ?? item.slots ?? 50
    ),
    joinedPlayers: Number(
      item.joinedPlayers ?? item.registered ?? item.joined_players ?? 0
    ),
    date:
      item.date ||
      item.tournament_date ||
      item.match_date ||
      item.scheduled_date ||
      "",
    time:
      item.time ||
      item.tournament_time ||
      item.match_time ||
      item.scheduled_time ||
      "",
    image: item.image || item.image_url || "",
    status: item.status || item.tournament_status || "Upcoming",
  };
};

const extractTournamentList = (data) => {
  if (Array.isArray(data)) return data;
  return [
    ...(Array.isArray(data?.tournaments) ? data.tournaments : []),
    ...(Array.isArray(data?.history) ? data.history : []),
    ...(Array.isArray(data?.matches) ? data.matches : []),
    ...(Array.isArray(data?.data) ? data.data : []),
    ...(Array.isArray(data?.results) ? data.results : []),
  ];
};

const matchesId = (item, id) =>
  String(item?.id || item?.tournament_id) === String(id);

const readCachedTournament = (id) => {
  try {
    const raw = localStorage.getItem(HOME_CACHE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return null;
    const found = list.find((item) => matchesId(item, id));
    return found ? normalizeTournament(found) : null;
  } catch {
    return null;
  }
};

const fetchTournamentFromServer = async (id) => {
  const endpoints = [
    "/api/tournaments",
    "/api/live-tournaments",
    "/api/tournament-history",
  ];

  const attempts = endpoints.map(async (endpoint) => {
    const response = await fetchTournamentApi(endpoint, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    const data = await getJson(response);
    const found = extractTournamentList(data).find((item) => matchesId(item, id));
    if (!found) {
      const notFound = new Error(
        "Tournament not found. Please check whether it has been published."
      );
      notFound.code = "NOT_FOUND";
      throw notFound;
    }
    return found;
  });

  try {
    return await Promise.any(attempts);
  } catch (aggregateError) {
    const errors = aggregateError?.errors || [];
    const notFoundError = errors.find((item) => item?.code === "NOT_FOUND");
    if (notFoundError) throw notFoundError;
    throw errors[errors.length - 1] || new Error("Unable to load tournament.");
  }
};

const TournamentDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [initialCached] = useState(() => readCachedTournament(id));
  const [tournament, setTournament] = useState(initialCached);
  const [isTournamentLoading, setIsTournamentLoading] = useState(!initialCached);
  const [isJoined, setIsJoined] = useState(false);
  const [isFull, setIsFull] = useState(false);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [statusReady, setStatusReady] = useState(false);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [liveSlots, setLiveSlots] = useState(initialCached?.joinedPlayers || 0);
  const [maxSlots, setMaxSlots] = useState(
    initialCached?.maxSlots > 0 ? initialCached.maxSlots : 50
  );
  const [isLoading, setIsLoading] = useState(false);
  const [balance, setBalance] = useState(0);
  const [user, setUser] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [soloPreviewCount, setSoloPreviewCount] = useState(null);

  const isMountedRef = useRef(true);
  const slotsLoadedRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const getProfileId = useCallback(() => {
    const session = getStoredSession();
    return session?.profile_id || session?.user?.profile_id || "";
  }, []);

  const loadBalance = useCallback(async () => {
    try {
      const storedUser = getStoredSession();
      const profileId =
        storedUser?.profile_id || storedUser?.user?.profile_id || "";

      if (!profileId) {
        if (isMountedRef.current) setBalance(0);
        return;
      }

      const supaWalletBalance = await fetchRegisterUserWalletBalance(profileId);
      let currentBalance = supaWalletBalance;
      let resolvedUsername =
        storedUser?.username || storedUser?.user?.username || "";

      if (currentBalance === null) {
        let data = null;
        const encodedProfileId = encodeURIComponent(profileId);
        const headers = getAuthHeaders({ Accept: "application/json" });

        for (const base of [USER_API, JOIN_API]) {
          try {
            const response = await fetch(
              `${base}/api/my-balance?profileId=${encodedProfileId}`,
              { method: "GET", headers, cache: "no-store" }
            );
            if (response.ok) {
              data = await response.json().catch(() => null);
              const rawBal = data?.wallet_balance ?? data?.balance;
              if (data && typeof rawBal !== "undefined") {
                currentBalance = Number(rawBal || 0);
                if (data?.username) resolvedUsername = data.username;
                break;
              }
            }
          } catch {
            // Try next balance microservice
          }
        }
      }

      const safeBalance = Number(currentBalance || 0);

      if (isMountedRef.current) {
        setBalance(Number.isFinite(safeBalance) ? safeBalance : 0);
        setUser({
          ...storedUser,
          username: resolvedUsername,
        });
      }
    } catch {
      if (isMountedRef.current) setBalance(0);
    } finally {
      if (isMountedRef.current) setBalanceLoading(false);
    }
  }, []);

  useEffect(() => {
    const profileId = getProfileId();
    if (!profileId) {
      setBalanceLoading(false);
      navigate("/login");
      return undefined;
    }
    loadBalance();

    const unsubBalance = subscribeTableChanges({
      channelPrefix: "td-wallet-balance",
      table: "registeruser",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 15000,
      onEvent: () => loadBalance(),
      onSync: (status) => {
        if (status === "poll" || status === "resumed" || status === "online") {
          loadBalance();
        }
      },
    });

    const handleBalanceEvt = () => loadBalance();
    window.addEventListener("balanceUpdate", handleBalanceEvt);

    return () => {
      unsubBalance();
      window.removeEventListener("balanceUpdate", handleBalanceEvt);
    };
  }, [getProfileId, loadBalance, navigate]);

  useEffect(() => {
    let active = true;
    const cached = readCachedTournament(id);

    setTournament((previous) =>
      previous && String(previous.id) === String(id) ? previous : cached
    );
    setIsTournamentLoading(!cached);
    setIsInitialLoading(true);
    setStatusReady(false);
    setIsJoined(false);
    setIsFull(false);
    setLiveSlots(cached?.joinedPlayers || 0);
    setMaxSlots(cached?.maxSlots > 0 ? cached.maxSlots : 50);
    setErrorMsg("");
    slotsLoadedRef.current = false;

    const fetchFresh = async () => {
      try {
        const found = await fetchTournamentFromServer(id);
        const normalized = normalizeTournament(found);

        if (!normalized || !normalized.id) {
          throw new Error("Invalid tournament data received from server.");
        }

        if (!active || !isMountedRef.current) return;

        setTournament((previous) =>
          previous && JSON.stringify(previous) === JSON.stringify(normalized)
            ? previous
            : normalized
        );

        if (!slotsLoadedRef.current) {
          setMaxSlots(normalized.maxSlots > 0 ? normalized.maxSlots : 50);
          setLiveSlots(normalized.joinedPlayers || 0);
        }
      } catch (error) {
        if (!active || !isMountedRef.current) return;
        if (error?.code === "NOT_FOUND" || !cached) {
          setTournament(null);
          setErrorMsg(error?.message || "Unable to load tournament.");
        }
      } finally {
        if (active && isMountedRef.current) {
          setIsTournamentLoading(false);
        }
      }
    };

    fetchFresh();
    return () => {
      active = false;
    };
  }, [id]);

  const tId = tournament?.id;
  const tDate = tournament?.date;
  const tTime = tournament?.time;
  const tMax = tournament?.maxSlots;

  const checkJoinStatus = useCallback(async () => {
    const profileId = getProfileId();
    const matchDate = String(tDate || "").trim();
    const matchTime = String(tTime || "").trim();
    if (!tId || !profileId || !matchDate || !matchTime) return;

    try {
      const joinParams = new URLSearchParams({
        profileId,
        date: matchDate,
        time: matchTime,
      });
      const joinRes = await fetch(
        `${JOIN_API}/api/check-join/${encodeURIComponent(id)}?${joinParams.toString()}`,
        {
          method: "GET",
          headers: getAuthHeaders({ Accept: "application/json" }),
          cache: "no-store",
        }
      );
      const joinData = await getJson(joinRes);
      if (isMountedRef.current) {
        setIsJoined(Boolean(joinData?.joined));
      }
    } catch {
      // Ignore transient check errors
    }
  }, [id, tId, tDate, tTime, getProfileId]);

  const checkSlots = useCallback(async () => {
    const matchDate = String(tDate || "").trim();
    const matchTime = String(tTime || "").trim();
    if (!tId || !matchDate || !matchTime) return;

    try {
      const slotsParams = new URLSearchParams({
        date: matchDate,
        time: matchTime,
      });
      const slotsRes = await fetch(
        `${JOIN_API}/api/tournament-slots-count/${encodeURIComponent(id)}?${slotsParams.toString()}`,
        {
          method: "GET",
          headers: getAuthHeaders({ Accept: "application/json" }),
          cache: "no-store",
        }
      );
      const slotsData = await getJson(slotsRes);
      const count = Number(slotsData?.registered ?? 0);
      const max = Number(slotsData?.max ?? tMax ?? 50);

      const safeCount = Number.isFinite(count) && count >= 0 ? count : 0;
      const safeMax = Number.isFinite(max) && max > 0 ? max : 50;

      if (isMountedRef.current) {
        slotsLoadedRef.current = true;
        setLiveSlots(safeCount);
        setMaxSlots(safeMax);
        setIsFull(safeCount >= safeMax);
      }
    } catch {
      // Ignore transient check errors
    }
  }, [id, tId, tDate, tTime, tMax]);

  useEffect(() => {
    if (!tId) return undefined;
    let active = true;

    const run = async () => {
      if (!getProfileId()) {
        if (active) setIsInitialLoading(false);
        return;
      }
      await Promise.all([checkJoinStatus(), checkSlots()]);
      if (active) {
        setStatusReady(true);
        setIsInitialLoading(false);
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [tId, getProfileId, checkJoinStatus, checkSlots]);

  useEffect(() => {
    if (!statusReady) return undefined;
    const refreshSlots = () => {
      if (document.visibilityState === "visible") {
        checkSlots();
      }
    };
    const interval = setInterval(refreshSlots, 10000);
    document.addEventListener("visibilitychange", refreshSlots);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshSlots);
    };
  }, [statusReady, checkSlots]);

  const isSoloClassic = Boolean(tournament) && isSoloClassicTournament(tournament);

  const { soloState } = useSoloPrizeSession({
    tournament,
    enabled: isSoloClassic,
    fallbackPaidPlayers: liveSlots,
  });

  if (isTournamentLoading) {
    return (
      <div className="ca-page-shell tdm-page">
        <div className="ca-skeleton" style={{ height: 92 }} />
        <div className="tdm-info-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="ca-skeleton" style={{ height: 94 }} />
          ))}
        </div>
        <div className="ca-skeleton" style={{ height: 260 }} />
      </div>
    );
  }

  if (!tournament) {
    return (
      <div className="ca-page-shell tdm-page">
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Tournament Not Found</h3>
          <p>{errorMsg || "Tournament is unavailable or has not been published."}</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/tournaments")}
          >
            <ArrowLeft size={16} />
            <span>Back to Tournaments</span>
          </button>
        </div>
      </div>
    );
  }

  const pageLoading = isInitialLoading || balanceLoading;
  const tournamentEntryFee = Number(tournament.entryFee || 0);
  const tournamentPrize = Number(tournament.prizePool || 0);
  const tournamentMaxSlots = Number(tournament.maxSlots || maxSlots || 50);
  const slotPercent =
    maxSlots > 0 ? Math.min(100, Math.round((liveSlots / maxSlots) * 100)) : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLoading) return;

    const playerName = String(e.target.bgmiIdName?.value || "").trim();
    const bgmiId = String(e.target.bgmiIdNumber?.value || "").trim();

    if (!playerName || !bgmiId) {
      setErrorMsg("Please enter your BGMI In-Game Name and Character ID.");
      return;
    }

    if (playerName.length > 20) {
      setErrorMsg("BGMI Name must be 20 characters or fewer.");
      return;
    }

    if (!validateBgmiId(bgmiId)) {
      setErrorMsg("Enter a valid numeric BGMI ID (6 to 15 digits).");
      return;
    }

    const profileId = getProfileId();
    if (!profileId) {
      setErrorMsg("Please sign in first.");
      navigate("/login");
      return;
    }

    if (!tournament.date || !tournament.time) {
      setErrorMsg("Tournament date or time is missing. Please refresh.");
      return;
    }

    const entryFee = tournamentEntryFee;

    if (entryFee > 0 && balance < entryFee) {
      setErrorMsg(
        `Insufficient wallet balance. Required: ₹${entryFee} · Available: ₹${balance}`
      );
      return;
    }

    if (liveSlots >= maxSlots) {
      setIsFull(true);
      setErrorMsg("Tournament lobby is currently full.");
      return;
    }

    if (isJoined) {
      setErrorMsg("You have already joined this tournament.");
      return;
    }

    setErrorMsg("");
    setIsLoading(true);

    try {
      const joinedMatch = {
        tournamentId: tournament.id,
        tournamentName: tournament.name,
        playerName,
        bgmiId,
        profileName: user?.username || user?.user?.username || "",
        profileId,
        mode: tournament.mode || "Classic",
        rulesShort: tournament.rulesShort || "",
        map: tournament.map || "Erangel",
        date: tournament.date,
        time: tournament.time,
        entryFee,
        prizePool: tournamentPrize,
        slots: tournamentMaxSlots,
      };

      const response = await fetch(`${JOIN_API}/api/join-tournament`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify(joinedMatch),
      });

      const result = await getJson(response);

      if (response.ok && result?.success === true) {
        try {
          const oldJoins = JSON.parse(
            localStorage.getItem("tournamentJoins") || "[]"
          );
          const newJoin = {
            tournamentId: tournament.id,
            tournamentName: tournament.name,
            bgmiId,
            playerName,
            profileId,
            mode: tournament.mode || "Classic",
            map: tournament.map || "Erangel",
            date: tournament.date,
            time: tournament.time,
            entryFee,
            prizePool: tournamentPrize,
            timestamp: Date.now(),
          };
          const updatedJoins = oldJoins
            .filter(
              (join) =>
                !(
                  String(join?.tournamentId || "") === String(tournament.id) &&
                  String(join?.profileId || "") === String(profileId)
                )
            )
            .concat(newJoin);
          localStorage.setItem("tournamentJoins", JSON.stringify(updatedJoins));
        } catch {
          // Ignore storage fallback error
        }

        await loadBalance();
        toast.success("Successfully joined the tournament lobby!");
        navigate("/my-matches", { replace: true });
        return;
      }

      if (result?.insufficientBalance === true) {
        setErrorMsg(result?.message || "Wallet balance insufficient.");
        if (Number.isFinite(Number(result?.balance))) {
          setBalance(Number(result.balance));
        }
        return;
      }

      if (result?.alreadyJoined === true) {
        setIsJoined(true);
        setErrorMsg(result?.message || "Already joined this tournament.");
        return;
      }

      if (String(result?.message || "").toLowerCase().includes("full")) {
        setIsFull(true);
        setErrorMsg(result?.message || "Tournament is full.");
        return;
      }

      setErrorMsg(result?.message || result?.error || "Tournament join failed.");
    } catch (error) {
      setErrorMsg(error?.message || "Tournament join failed.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ca-page-shell tdm-page">
      <div className="tdm-top-nav">
        <button
          type="button"
          className="ca-btn-secondary"
          onClick={() => navigate("/tournaments")}
        >
          <ArrowLeft size={15} />
          <span>Back to Tournaments</span>
        </button>
      </div>

      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            {tournament.mode} · {tournament.type}
          </span>
          <h1 className="ca-page-title">{tournament.name}</h1>
          <div className="tdm-meta-strip">
            <span>
              <MapPin size={14} /> {tournament.map || "Erangel"}
            </span>
            {tournament.date && (
              <span>
                <Calendar size={14} /> {tournament.date}
              </span>
            )}
            {tournament.time && (
              <span>
                <Clock size={14} /> {tournament.time}
              </span>
            )}
          </div>
        </div>
      </header>

      <div className="tdm-info-grid">
        <div className="tdm-info-card">
          <span className="tdm-info-label">
            <Coins size={15} /> {isSoloClassic ? "Entry Fee / Player" : "Entry Fee"}
          </span>
          <strong className="tdm-info-value ca-mono">
            {tournamentEntryFee === 0 ? "FREE" : `₹${tournamentEntryFee}`}
          </strong>
        </div>

        <div className="tdm-info-card">
          <span className="tdm-info-label">
            <Wallet size={15} /> Wallet Balance
          </span>
          <strong
            className={`tdm-info-value ca-mono ${
              balanceLoading
                ? ""
                : balance >= tournamentEntryFee
                  ? "text-green"
                  : "text-red"
            }`}
          >
            {balanceLoading ? "..." : `₹${balance.toLocaleString("en-IN")}`}
          </strong>
          {!balanceLoading && balance < tournamentEntryFee && (
            <Link to="/deposit" className="tdm-topup-link">
              Add Funds
            </Link>
          )}
        </div>

        {isSoloClassic && soloState ? (
          <>
            <div className="tdm-info-card">
              <span className="tdm-info-label">
                <Users size={15} /> Joined Paid Players
              </span>
              <strong className="tdm-info-value ca-mono">
                {soloState.isCancelledRefunded ? "—" : soloState.paidPlayers}
              </strong>
              <span className="tdm-info-sub">
                {soloState.isFrozen
                  ? "Locked payout count"
                  : "Updated in real time"}
              </span>
            </div>

            <div className="tdm-info-card">
              <span className="tdm-info-label">
                {soloState.isCancelledRefunded ? (
                  <>
                    <Ban size={15} /> Session Status
                  </>
                ) : soloState.isFrozen ? (
                  <>
                    <Lock size={15} /> Locked Pool
                  </>
                ) : (
                  <>
                    <Trophy size={15} /> Live Prize Pool
                  </>
                )}
              </span>
              <strong
                className={`tdm-info-value ca-mono ${
                  soloState.isCancelledRefunded ? "text-red" : "text-gold"
                }`}
              >
                {soloState.isCancelledRefunded
                  ? "Cancelled"
                  : `₹${soloState.pool.toLocaleString("en-IN")}`}
              </strong>
              {!soloState.isCancelledRefunded && (
                <span className="tdm-info-sub ca-mono">
                  Collection: ₹{soloState.collection.toLocaleString("en-IN")}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="tdm-info-card">
            <span className="tdm-info-label">
              <Trophy size={15} /> Prize Pool
            </span>
            <strong className="tdm-info-value ca-mono text-gold">
              ₹{tournamentPrize.toLocaleString("en-IN")}
            </strong>
          </div>
        )}

        <div className="tdm-info-card">
          <span className="tdm-info-label">
            <Users size={15} /> Lobby Slots
          </span>
          <strong className="tdm-info-value ca-mono">
            {isInitialLoading ? "..." : `${liveSlots}/${maxSlots}`}
          </strong>
          <div className="tdm-slot-bar">
            <div className="tdm-slot-fill" style={{ width: `${slotPercent}%` }} />
          </div>
        </div>
      </div>

      {isSoloClassic && soloState && (() => {
        const safeCap = Math.max(1, Math.floor(Number(maxSlots) || 50));
        const presets = Array.from(
          new Set([5, 10, 20, 30, safeCap].filter((n) => n >= 1 && n <= safeCap))
        ).sort((a, b) => a - b);

        const isSimulating =
          !soloState.isCancelledRefunded &&
          !soloState.isFrozen &&
          soloPreviewCount !== null;
        const simCalc = isSimulating
          ? calculateSoloPrizes({
              paidPlayers: soloPreviewCount,
              collection: soloPreviewCount * tournamentEntryFee,
            })
          : null;

        const displayedRanks = isSimulating ? simCalc.ranks : soloState.ranks;
        const displayedCount = isSimulating
          ? simCalc.paidPlayers
          : soloState.paidPlayers;
        const displayedPool = isSimulating ? simCalc.pool : soloState.pool;
        const displayedCollection = isSimulating
          ? simCalc.collection
          : soloState.collection;

        return (
          <section className="ca-surface-card solo-breakdown-card">
            {soloState.isCancelledRefunded ? (
              <div className="solo-cancelled-panel" role="status">
                <div className="solo-cancelled-badge">
                  <Ban size={18} />
                  <span>{SOLO_CANCELLED_BADGE}</span>
                </div>
                <p>
                  This Solo match session has been cancelled and refunded. Check your
                  Wallet History for the refund entry.
                </p>
              </div>
            ) : (
              <>
                <div className="solo-breakdown-head">
                  <div>
                    <h3>
                      {soloState.isFrozen
                        ? "Locked Solo Rank Payouts"
                        : isSimulating
                          ? `Estimated Payouts (${displayedCount} Players)`
                          : "Live Solo Rank Prize Breakdown"}
                    </h3>
                    <p>
                      {displayedCount > 0 ? (
                        <>
                          Total payouts ₹{displayedPool.toLocaleString("en-IN")} from ₹
                          {displayedCollection.toLocaleString("en-IN")} collection across
                          top {Math.min(10, displayedCount)} rank
                          {Math.min(10, displayedCount) === 1 ? "" : "s"}
                        </>
                      ) : (
                        "Select a player count below to preview payouts for any lobby size."
                      )}
                    </p>
                  </div>

                  {soloState.isFrozen && (
                    <span className="solo-frozen-badge">
                      <Lock size={13} />
                      <span>Frozen</span>
                    </span>
                  )}
                </div>

                {!soloState.isFrozen && (
                  <div className="solo-sim-bar" role="group" aria-label="Preview payouts by player count">
                    <button
                      type="button"
                      className={`solo-sim-chip ${soloPreviewCount === null ? "is-active" : ""}`}
                      onClick={() => setSoloPreviewCount(null)}
                    >
                      Live ({soloState.paidPlayers})
                    </button>
                    {presets.map((count) => (
                      <button
                        key={count}
                        type="button"
                        className={`solo-sim-chip ${soloPreviewCount === count ? "is-active" : ""}`}
                        onClick={() => setSoloPreviewCount(count)}
                      >
                        {count === safeCap ? `Full (${count})` : `${count} Players`}
                      </button>
                    ))}
                  </div>
                )}

                {displayedRanks.length > 0 ? (
                  <div className="solo-ranks-table-grid">
                    {displayedRanks.map((item) => (
                      <div
                        key={item.rank}
                        className={`solo-rank-tile ${
                          item.rank === 1
                            ? "rank-gold"
                            : item.rank === 2
                              ? "rank-silver"
                              : item.rank === 3
                                ? "rank-bronze"
                                : ""
                        }`}
                      >
                        <span className="solo-rank-num">Rank #{item.rank}</span>
                        <strong className="solo-rank-prize ca-mono">
                          ₹{item.amount.toLocaleString("en-IN")}
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="solo-empty-ranks-box">
                    <Trophy size={18} />
                    <span>
                      Dynamic rank prizes appear here automatically as soon as paid
                      players join this session.
                    </span>
                  </div>
                )}

                <p className="solo-breakdown-footnote">
                  {SOLO_FOOTNOTE} Ranks 4 to 10 always receive equal amounts.
                </p>
              </>
            )}
          </section>
        );
      })()}

      {tournament.rulesShort && (
        <div className="ca-surface-card tdm-brief-card">
          <h3>Match Brief</h3>
          <p>{tournament.rulesShort}</p>
        </div>
      )}

      <section className="ca-surface-card tdm-register-card">
        {pageLoading ? (
          <div className="tdm-status-box">
            <Loader2 size={24} className="spin-icon" />
            <h3>Checking Lobby & Wallet Status...</h3>
            <p>Confirming slot availability and account balance.</p>
          </div>
        ) : isFull ? (
          <div className="tdm-status-box tdm-status-full">
            <AlertTriangle size={26} />
            <h3>Tournament Lobby Full</h3>
            <p>All {maxSlots} slots have been claimed. Explore other active lobbies.</p>
            <Link to="/tournaments" className="ca-btn-primary">
              Browse Other Lobbies
            </Link>
          </div>
        ) : isJoined ? (
          <div className="tdm-status-box tdm-status-joined">
            <CheckCircle2 size={28} />
            <h3>You Are Registered</h3>
            <p>
              Room ID and Password will appear in My Matches and Notifications
              before match start.
            </p>
            <Link to="/my-matches" className="ca-btn-primary">
              View My Matches
            </Link>
          </div>
        ) : (
          <>
            <div className="tdm-form-head">
              <h2>Register In-Game Details</h2>
              <p>
                Enter your exact BGMI Character Name & ID. Wrong IDs may be disqualified.
              </p>
            </div>

            {errorMsg && (
              <div className="tdm-error-alert" role="alert">
                <AlertTriangle size={16} />
                <span>{errorMsg}</span>
              </div>
            )}

            <form className="tdm-register-form" onSubmit={handleSubmit}>
              <div className="tdm-field">
                <label htmlFor="bgmiIdName">
                  <Gamepad2 size={15} /> BGMI In-Game Name
                </label>
                <input
                  id="bgmiIdName"
                  name="bgmiIdName"
                  type="text"
                  required
                  placeholder="Exact IGN as shown in BGMI"
                  maxLength={20}
                  autoComplete="off"
                  disabled={isLoading}
                />
              </div>

              <div className="tdm-field">
                <label htmlFor="bgmiIdNumber">
                  <Hash size={15} /> BGMI Character ID
                </label>
                <input
                  id="bgmiIdNumber"
                  name="bgmiIdNumber"
                  type="text"
                  required
                  placeholder="Numeric BGMI ID (e.g. 5123456789)"
                  maxLength={15}
                  inputMode="numeric"
                  autoComplete="off"
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 15);
                  }}
                  disabled={isLoading}
                />
              </div>

              <div className="tdm-fairplay-note">
                <ShieldCheck size={16} />
                <span>
                  Review <Link to="/rules">Rules & Anti-Cheat Policy</Link> before confirming entry.
                </span>
              </div>

              <button
                type="submit"
                className="ca-btn-primary tdm-submit-btn"
                disabled={isLoading || balance < tournamentEntryFee}
              >
                {isLoading
                  ? "Confirming Registration..."
                  : balance < tournamentEntryFee
                    ? "Insufficient Balance"
                    : tournamentEntryFee === 0
                      ? "Confirm Free Entry"
                      : `Confirm & Pay ₹${tournamentEntryFee}`}
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
};

export default TournamentDetails;