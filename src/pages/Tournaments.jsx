import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Trophy, Search, RefreshCw, AlertTriangle } from "lucide-react";
import TournamentCard from "../components/TournamentCard";
import { fetchTournamentApi } from "../utils/tournamentApi";
import { subscribeTableChanges } from "../utils/realtimeSync";
import { isUpcomingOpenTournament } from "../utils/matchLifecycle";
import "./Tournaments.css";

const isTrue = (value) =>
  value === true || value === "true" || value === 1 || value === "1";

const isFalse = (value) =>
  value === false || value === "false" || value === 0 || value === "0";

const getJson = async (response) => {
  const text = await response.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Server returned an invalid response.");
  }
  if (!response.ok) {
    throw new Error(data.message || data.error || `Server error: ${response.status}`);
  }
  return data;
};

const getTournamentList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.tournaments)) return data.tournaments;
  if (Array.isArray(data.data)) return data.data;
  return [];
};

const normalizeTournament = (t) => {
  const entryFee = Number(t.entryFee ?? t.entry_fee ?? 0);
  const prizePool = Number(t.prizePool ?? t.prize_pool ?? 0);
  const perKill = Number(t.perKill ?? t.per_kill ?? 0);
  const totalSlots = Number(t.totalSlots ?? t.slots ?? t.maxSlots ?? 0);
  const joinedPlayers = Array.isArray(t.joinedPlayers)
    ? t.joinedPlayers.length
    : Number(t.joinedPlayers ?? t.registered ?? 0);

  return {
    ...t,
    id: t.id || t.tournament_id,
    tournament_id: t.tournament_id || t.id,
    name: t.name || t.tournament_name || "Untitled Tournament",
    tournament_name: t.tournament_name || t.name || "Untitled Tournament",
    mode: t.mode || t.game_mode || "",
    game_mode: t.game_mode || t.mode || "",
    type: t.type || t.match_type || "",
    match_type: t.match_type || t.type || "",
    map: t.map || t.map_name || t.tournament_map || t.mapName || "Erangel",
    date: t.date || "",
    time: t.time || "",
    entryFee,
    entry_fee: entryFee,
    prizePool,
    prize_pool: prizePool,
    perKill,
    per_kill: perKill,
    totalSlots,
    slots: totalSlots,
    maxSlots: totalSlots,
    joinedPlayers,
    registered: joinedPlayers,
    description: t.description || "",
    rules: t.rules || t.description || "",
    rulesShort: t.rulesShort || t.description || t.rules || t.match_type || "",
    image: t.image || t.image_url || "",
    image_url: t.image_url || t.image || "",
    status: t.status || t.tournament_status || "Upcoming",
    tournament_status: t.tournament_status || t.status || "Upcoming",
    published: t.published,
    is_visible: t.is_visible,
    is_hidden: t.is_hidden,
    created_at: t.created_at || null,
  };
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

const Tournaments = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("default");

  const category = (searchParams.get("category") || "").trim().toLowerCase();
  const rawMode = (searchParams.get("mode") || "all").trim().toLowerCase();

  const fetchTournaments = useCallback(async () => {
    try {
      setError("");
      const response = await fetchTournamentApi("/api/tournaments", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const data = await getJson(response);
      const list = getTournamentList(data);
      const normalized = list
        .map(normalizeTournament)
        .filter((t) => {
          if (!t.id) return false;
          if (isTrue(t.is_hidden) || isFalse(t.is_visible)) return false;
          if (t.published !== undefined && t.published !== null && !isTrue(t.published)) {
            return false;
          }
          if (!isUpcomingOpenTournament(t)) return false;
          return true;
        });
      setTournaments(normalized);
    } catch (err) {
      setError(err.message || "Unable to load tournaments. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTournaments();

    let timer;
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fetchTournaments(), 400);
    };

    const unsubTournaments = subscribeTableChanges({
      channelPrefix: "tournaments-list",
      table: "create_tournament",
      pollIntervalMs: 12000,
      onEvent: scheduleRefresh,
      onSync: (state) => {
        if (state === "resumed" || state === "online" || state === "poll") {
          fetchTournaments();
        }
      },
    });

    const unsubJoins = subscribeTableChanges({
      channelPrefix: "tournaments-joins",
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

  const availableCategories = useMemo(() => {
    const map = new Map();
    tournaments.forEach((t) => {
      getTournamentCategories(t).forEach((cat) => {
        if (!map.has(cat.value)) {
          map.set(cat.value, { ...cat, count: 1 });
        } else {
          map.get(cat.value).count += 1;
        }
      });
    });
    return Array.from(map.values());
  }, [tournaments]);

  const filteredTournaments = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const list = tournaments.filter((t) => {
      let categoryMatch = true;

      if (!category || category === "all") {
        if (rawMode !== "all") {
          const combined = `${t.game_mode} ${t.match_type}`.toLowerCase().replace(/\s+/g, "");
          if (rawMode.includes("1v1")) categoryMatch = combined.includes("1v1");
          else if (rawMode.includes("2v2")) categoryMatch = combined.includes("2v2");
          else if (rawMode.includes("4v4")) categoryMatch = combined.includes("4v4");
        }
      } else {
        const tournamentCategories = getTournamentCategories(t);
        categoryMatch = tournamentCategories.some(
          (item) => item.value.toLowerCase() === category
        );
      }

      if (!categoryMatch) return false;
      if (!query) return true;

      return (
        String(t.name || "").toLowerCase().includes(query) ||
        String(t.map || "").toLowerCase().includes(query) ||
        String(t.mode || "").toLowerCase().includes(query) ||
        String(t.tournament_id || "").toLowerCase().includes(query)
      );
    });

    if (sortBy === "entry-low") {
      return [...list].sort((a, b) => a.entryFee - b.entryFee);
    }
    if (sortBy === "prize-high") {
      return [...list].sort((a, b) => b.prizePool - a.prizePool);
    }
    return list;
  }, [tournaments, category, rawMode, searchQuery, sortBy]);

  const getPageTitle = () => {
    if (!category || category === "all") {
      if (rawMode.includes("1v1")) return "1v1 TDM Brackets";
      if (rawMode.includes("2v2")) return "2v2 TDM Brackets";
      if (rawMode.includes("4v4")) return "4v4 TDM Brackets";
      return "All Tournaments";
    }
    if (category.startsWith("map:")) {
      const slug = category.replace("map:", "");
      return slug.charAt(0).toUpperCase() + slug.slice(1) + " Lobbies";
    }
    return category.replace("mode:", "").toUpperCase();
  };

  const handleCategoryChange = (value) => {
    if (value === "all") {
      setSearchParams({});
    } else {
      setSearchParams({ category: value });
    }
  };

  return (
    <div className="ca-page-shell tournaments-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Trophy size={14} /> TOURNAMENT LOBBIES
          </span>
          <h1 className="ca-page-title">{getPageTitle()}</h1>
          <p className="ca-page-subtitle">
            Select a bracket to view live slots, prize breakdown, and join instantly.
          </p>
        </div>

        <div className="tournaments-count-badge ca-mono">
          {loading ? "Syncing..." : `${filteredTournaments.length} Lobbies`}
        </div>
      </header>

      {/* Search & Controls */}
      <div className="tournaments-toolbar">
        <div className="tournaments-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by tournament name, map, or ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search tournaments"
          />
        </div>

        <select
          className="tournaments-sort-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          aria-label="Sort tournaments"
        >
          <option value="default">Sort: Featured</option>
          <option value="entry-low">Entry Fee: Low to High</option>
          <option value="prize-high">Prize Pool: High to Low</option>
        </select>
      </div>

      {/* Category Tabs */}
      <div className="tournaments-category-bar">
        <button
          type="button"
          className={`tour-cat-btn ${!category || category === "all" ? "active" : ""}`}
          onClick={() => handleCategoryChange("all")}
        >
          All ({tournaments.length})
        </button>

        {availableCategories.map((cat) => (
          <button
            key={cat.value}
            type="button"
            className={`tour-cat-btn ${category === cat.value.toLowerCase() ? "active" : ""}`}
            onClick={() => handleCategoryChange(cat.value)}
          >
            {cat.label} ({cat.count})
          </button>
        ))}
      </div>

      {/* Grid Content */}
      {loading ? (
        <div className="tournaments-grid">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="ca-skeleton tour-skeleton" />
          ))}
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Tournaments</h3>
          <p>{error}</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => {
              setLoading(true);
              fetchTournaments();
            }}
          >
            <RefreshCw size={15} />
            <span>Retry</span>
          </button>
        </div>
      ) : filteredTournaments.length > 0 ? (
        <div className="tournaments-grid">
          {filteredTournaments.map((t) => (
            <TournamentCard key={t.id} t={t} />
          ))}
        </div>
      ) : (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Trophy size={24} />
          </div>
          <h3>No Tournaments Matched</h3>
          <p>Try clearing your search query or switching to All Categories.</p>
          <button
            type="button"
            className="ca-btn-secondary"
            onClick={() => {
              setSearchQuery("");
              handleCategoryChange("all");
            }}
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
};

export default Tournaments;
