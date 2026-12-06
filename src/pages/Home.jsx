import { useNavigate, Link } from "react-router-dom";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { motion } from "framer-motion";
import {
  Trophy,
  Radio,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  Crosshair,
  SlidersHorizontal,
} from "lucide-react";
import TournamentCard from "../components/TournamentCard";
import { subscribeTableChanges } from "../utils/realtimeSync";
import { fetchTournamentApi } from "../utils/tournamentApi";
import heroArenaImg from "../assets/images/hero_crimson_arena_1796537118576.jpg";
import "./Home.css";

const CACHE_KEY = "bgmi_home_tournaments_v1";

const readCache = () => {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeCache = (list) => {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
};

const isTrue = (value) =>
  value === true || value === "true" || value === 1 || value === "1";

const isFalse = (value) =>
  value === false || value === "false" || value === 0 || value === "0";

const getTournamentList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.tournaments)) return data.tournaments;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const filterPublishedTournaments = (tournaments) => {
  return tournaments.filter((t) => {
    if (!t || typeof t !== "object") return false;

    const publishedValue = t.published;
    const hiddenValue = t.is_hidden;
    const visibleValue = t.is_visible;

    const status = String(t.tournament_status || t.status || "")
      .trim()
      .toLowerCase()
      .replace(/[\s_-]+/g, "");

    if (isTrue(hiddenValue)) return false;
    if (isFalse(visibleValue)) return false;

    if (
      publishedValue !== undefined &&
      publishedValue !== null &&
      !isTrue(publishedValue)
    ) {
      return false;
    }

    const upcomingStatuses = [
      "upcoming",
      "published",
      "open",
      "registrationopen",
      "scheduled",
      "active",
    ];

    if (status && !upcomingStatuses.includes(status)) {
      return false;
    }

    return true;
  });
};

const deduplicateTournaments = (tournaments) => {
  const uniqueTournaments = new Map();

  tournaments.forEach((t, index) => {
    const name = String(t.tournament_name || t.name || "").trim().toLowerCase();
    const date = String(t.date || "").trim();
    const time = String(t.time || "").trim();
    const gameMode = String(t.game_mode || t.mode || "").trim().toLowerCase();
    const matchType = String(t.match_type || t.type || "").trim().toLowerCase();
    const mapName = String(t.map || t.map_name || t.tournament_map || "")
      .trim()
      .toLowerCase();
    const tournamentId = t.tournament_id || t.id || "";

    const duplicateKey =
      name && date && time && gameMode && matchType
        ? [name, date, time, gameMode, matchType, mapName].join("|")
        : tournamentId
          ? `id:${tournamentId}`
          : `record:${index}`;

    const existing = uniqueTournaments.get(duplicateKey);
    if (!existing) {
      uniqueTournaments.set(duplicateKey, t);
      return;
    }

    const getJoinedCount = (item) => {
      if (Array.isArray(item.joinedPlayers)) return item.joinedPlayers.length;
      return Number(item.joinedPlayers || item.registered || 0);
    };

    if (getJoinedCount(t) > getJoinedCount(existing)) {
      uniqueTournaments.set(duplicateKey, t);
    }
  });

  return Array.from(uniqueTournaments.values());
};

const slugify = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const getTournamentCategories = (t) => {
  const categories = [];
  const mapName = String(
    t.map || t.map_name || t.tournament_map || t.mapName || ""
  ).trim();

  if (mapName) {
    categories.push({
      value: `map:${slugify(mapName)}`,
      label: mapName,
      type: "map",
    });
  }

  const gameMode = String(t.game_mode || t.mode || "").trim();
  const matchType = String(t.match_type || t.type || "").trim();
  const combined = `${gameMode} ${matchType}`;
  const tdmMatch = combined.match(/\b(1v1|2v2|4v4)\b/i);
  const isTDM = /tdm/i.test(combined) || Boolean(tdmMatch);

  if (isTDM) {
    const matchSize = tdmMatch ? tdmMatch[1].toUpperCase() : "";
    const label = matchSize ? `TDM ${matchSize}` : "TDM";
    categories.push({
      value: `mode:${slugify(label)}`,
      label,
      type: "mode",
    });
  }

  return categories;
};

const buildTournamentCategories = (tournaments) => {
  const categoryMap = new Map();
  tournaments.forEach((t) => {
    getTournamentCategories(t).forEach((category) => {
      const existing = categoryMap.get(category.value);
      if (existing) {
        existing.count += 1;
      } else {
        categoryMap.set(category.value, { ...category, count: 1 });
      }
    });
  });
  return Array.from(categoryMap.values());
};

const Home = () => {
  const navigate = useNavigate();
  const [featured, setFeatured] = useState(() => readCache());
  const [activeCategory, setActiveCategory] = useState("all");
  const [loading, setLoading] = useState(() => readCache().length === 0);
  const [error, setError] = useState("");
  const requestIdRef = useRef(0);

  const categories = useMemo(
    () => buildTournamentCategories(featured),
    [featured]
  );

  const visibleTournaments = useMemo(() => {
    if (activeCategory === "all") return featured;
    return featured.filter((t) =>
      getTournamentCategories(t).some((cat) => cat.value === activeCategory)
    );
  }, [featured, activeCategory]);

  const totalPrizePool = useMemo(
    () =>
      featured.reduce(
        (sum, item) => sum + Number(item?.winnerPrize ?? item?.prizePool ?? item?.prize_pool ?? 0),
        0
      ),
    [featured]
  );

  const fetchTournaments = useCallback(async (silent = false) => {
    const currentRequestId = ++requestIdRef.current;

    try {
      if (!silent) setError("");

      const response = await fetchTournamentApi("/api/tournaments", {
        method: "GET",
        headers: { Accept: "application/json" },
      });

      const responseText = await response.text();
      let data;
      try {
        data = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error("Server returned invalid JSON response.");
      }

      if (!response.ok) {
        throw new Error(
          data.message ||
            data.error ||
            `Unable to load tournaments (${response.status}).`
        );
      }

      if (currentRequestId !== requestIdRef.current) return;

      const tournamentList = getTournamentList(data);
      const publishedList = filterPublishedTournaments(tournamentList);
      const uniqueList = deduplicateTournaments(publishedList);

      setFeatured(uniqueList);
      writeCache(uniqueList);
      setError("");
    } catch (err) {
      if (currentRequestId !== requestIdRef.current) return;
      if (!silent) {
        setError(err.message || "Something went wrong while loading tournaments.");
      }
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    fetchTournaments(false);
    return () => {
      requestIdRef.current += 1;
    };
  }, [fetchTournaments]);

  useEffect(() => {
    let timer;
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchTournaments(true), 450);
    };

    const unsubTournaments = subscribeTableChanges({
      channelPrefix: "home-tourneys",
      table: "create_tournament",
      pollIntervalMs: 20000,
      onEvent: scheduleRefresh,
      onSync: (state) => {
        if (state === "resumed" || state === "online" || state === "poll") {
          fetchTournaments(true);
        }
      },
    });

    const unsubJoins = subscribeTableChanges({
      channelPrefix: "home-joins",
      table: "tournament_joins",
      pollIntervalMs: 0,
      onEvent: scheduleRefresh,
    });

    return () => {
      clearTimeout(timer);
      unsubTournaments();
      unsubJoins();
    };
  }, [fetchTournaments]);

  const handleRetry = () => {
    setLoading(true);
    setError("");
    fetchTournaments(false);
  };

  return (
    <div className="home-arena-page">
      {/* Cinematic Hero Banner */}
      <motion.section
        className="home-hero-banner"
        style={{ backgroundImage: `url("${heroArenaImg}")` }}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
      >
        <div className="home-hero-scrim" />
        <div className="home-hero-content">
          <span className="home-hero-kicker">
            <Radio size={14} /> LIVE COMPETITIVE ARENA
          </span>

          <h1 className="home-hero-title">
            CRIMSON <span>ARENA</span>
          </h1>

          <p className="home-hero-desc">
            Join scheduled Solo, Duo, Squad, and TDM custom lobbies with live
            slot telemetry and instant room credential alerts.
          </p>

          <div className="home-hero-actions">
            <button
              type="button"
              className="ca-btn-primary"
              onClick={() => navigate("/tournaments")}
            >
              <Trophy size={16} />
              <span>Browse Tournaments ({featured.length})</span>
              <ArrowRight size={16} />
            </button>

            <Link to="/my-matches" className="ca-btn-secondary">
              <Crosshair size={16} />
              <span>My Matches</span>
            </Link>

            <Link to="/rules" className="ca-btn-secondary">
              <ShieldCheck size={16} />
              <span>Rules</span>
            </Link>
          </div>
        </div>

        <div className="home-hero-metrics">
          <div className="home-metric-box">
            <span>Active Lobbies</span>
            <strong className="ca-mono">{featured.length}</strong>
          </div>
          <div className="home-metric-box">
            <span>Combined Prizes</span>
            <strong className="ca-mono home-metric-gold">
              ₹{totalPrizePool.toLocaleString("en-IN")}
            </strong>
          </div>
        </div>
      </motion.section>

      {/* Filter & Section Heading */}
      <section className="home-tournaments-block">
        <div className="home-section-header">
          <div>
            <h2 className="home-section-title">Featured Lobbies</h2>
            <p className="home-section-sub">
              Real-time slots synced automatically across active brackets
            </p>
          </div>

          <div className="home-filter-scroll" role="tablist" aria-label="Tournament categories">
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === "all"}
              className={`home-filter-tab ${activeCategory === "all" ? "active" : ""}`}
              onClick={() => setActiveCategory("all")}
            >
              <SlidersHorizontal size={13} />
              <span>All ({featured.length})</span>
            </button>

            {categories.map((cat) => (
              <button
                key={cat.value}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.value}
                className={`home-filter-tab ${activeCategory === cat.value ? "active" : ""}`}
                onClick={() => setActiveCategory(cat.value)}
              >
                <span>{cat.label} ({cat.count})</span>
              </button>
            ))}
          </div>
        </div>

        {loading && featured.length === 0 ? (
          <div className="home-tour-grid">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="ca-skeleton home-skeleton-card" />
            ))}
          </div>
        ) : !loading && error && featured.length === 0 ? (
          <div className="ca-error-state">
            <div className="ca-empty-icon">
              <AlertTriangle size={24} />
            </div>
            <h3>Unable to Load Tournaments</h3>
            <p>{error}</p>
            <button type="button" className="ca-btn-primary" onClick={handleRetry}>
              <RefreshCw size={15} />
              <span>Retry Connection</span>
            </button>
          </div>
        ) : visibleTournaments.length === 0 ? (
          <div className="ca-empty-state">
            <div className="ca-empty-icon">
              <Trophy size={24} />
            </div>
            <h3>No Active Tournaments</h3>
            <p>
              New matches appear here automatically as soon as brackets are published.
            </p>
          </div>
        ) : (
          <div className="home-tour-grid">
            {visibleTournaments.map((t, index) => (
              <TournamentCard
                key={t.tournament_id || t.id || index}
                t={t}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default Home;