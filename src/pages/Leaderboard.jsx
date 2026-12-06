import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Medal,
  Crown,
  Crosshair,
  Trophy,
  Search,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";
import { getProfileId, getAuthHeaders } from "../utils/security";
import { fetchTournamentApi } from "../utils/tournamentApi";
import "./Leaderboard.css";

const aggregateStandings = (matchesList = []) => {
  const playerMap = new Map();

  matchesList.forEach((match) => {
    const results = Array.isArray(match.results) ? match.results : [];
    results.forEach((entry) => {
      const pid = String(
        entry.profile_id ||
          entry.profileId ||
          entry.bgmi_id ||
          entry.player_name ||
          entry.bgmi_name ||
          ""
      ).trim();

      if (!pid) return;

      const name =
        entry.player_name ||
        entry.bgmi_name ||
        entry.profile_name ||
        `Player ${pid.slice(-4)}`;

      const kills = Number(entry.kills || 0);
      const winning = Number(
        entry.total_winning ?? entry.amount ?? entry.winning_amount ?? 0
      );
      const rank = Number(entry.rank_position || entry.rank || 0);

      const current = playerMap.get(pid) || {
        profileId: pid,
        name,
        matches: 0,
        wins: 0,
        kills: 0,
        winnings: 0,
      };

      current.matches += 1;
      if (rank === 1) current.wins += 1;
      current.kills += Number.isFinite(kills) ? kills : 0;
      current.winnings += Number.isFinite(winning) ? winning : 0;
      if (name && current.name.startsWith("Player ")) current.name = name;

      playerMap.set(pid, current);
    });
  });

  return Array.from(playerMap.values()).sort((a, b) => {
    if (b.winnings !== a.winnings) return b.winnings - a.winnings;
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.kills - a.kills;
  });
};

const Leaderboard = () => {
  const profileId = getProfileId();
  const [rankings, setRankings] = useState([]);
  const [personalStats, setPersonalStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("winnings");

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const headers = getAuthHeaders({ Accept: "application/json" });

      const historyReq = fetchTournamentApi("/api/tournament-history", {
        headers,
      })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);

      const playerMatchReq = profileId
        ? fetchTournamentApi(
            `/api/player/match-history?profileId=${encodeURIComponent(
              profileId
            )}`,
            { headers }
          )
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null);

      const myWinsReq = profileId
        ? fetchTournamentApi(
            `/api/my-winning-history?profileId=${encodeURIComponent(
              profileId
            )}`,
            { headers }
          )
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null);

      const [historyData, playerMatchData, myWinsData] = await Promise.all([
        historyReq,
        playerMatchReq,
        myWinsReq,
      ]);

      const globalMatches = Array.isArray(historyData)
        ? historyData
        : Array.isArray(historyData?.tournaments)
        ? historyData.tournaments
        : Array.isArray(historyData?.matches)
        ? historyData.matches
        : Array.isArray(historyData?.data)
        ? historyData.data
        : [];

      const fallbackMatches = Array.isArray(playerMatchData?.matches)
        ? playerMatchData.matches
        : [];

      const sourceMatches =
        globalMatches.length > 0 ? globalMatches : fallbackMatches;

      const board = aggregateStandings(sourceMatches);
      setRankings(board);

      const myRecords = Array.isArray(myWinsData)
        ? myWinsData
        : Array.isArray(myWinsData?.history)
        ? myWinsData.history
        : Array.isArray(myWinsData?.data)
        ? myWinsData.data
        : [];

      if (myRecords.length > 0) {
        const totalWins = myRecords.filter(
          (r) => Number(r.rank_position) === 1
        ).length;
        const totalKills = myRecords.reduce(
          (sum, r) => sum + Number(r.kills || 0),
          0
        );
        const totalEarn = myRecords.reduce(
          (sum, r) =>
            sum + Number(r.total_winning ?? r.winner_prize ?? r.totalWinning ?? 0),
          0
        );
        setPersonalStats({
          matches: myRecords.length,
          wins: totalWins,
          kills: totalKills,
          winnings: totalEarn,
        });
      } else {
        const me = board.find((p) => String(p.profileId) === String(profileId));
        setPersonalStats(me || null);
      }
    } catch (err) {
      setError(err.message || "Unable to load rankings right now.");
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const sortedBoard = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? rankings.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            String(r.profileId).toLowerCase().includes(q)
        )
      : rankings;

    return [...filtered].sort((a, b) => {
      if (sortBy === "kills") return b.kills - a.kills || b.winnings - a.winnings;
      if (sortBy === "wins") return b.wins - a.wins || b.winnings - a.winnings;
      return b.winnings - a.winnings || b.kills - a.kills;
    });
  }, [rankings, search, sortBy]);

  const podium = sortedBoard.slice(0, 3);

  return (
    <div className="ca-page-shell lb-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Medal size={14} /> SEASON STANDINGS
          </span>
          <h1 className="ca-page-title">Leaderboard</h1>
          <p className="ca-page-subtitle">
            Verified Crimson Arena rankings compiled directly from completed match scoreboards.
          </p>
        </div>

        <button type="button" className="ca-btn-secondary" onClick={loadLeaderboard}>
          <RefreshCw size={15} />
          <span>Refresh Standings</span>
        </button>
      </header>

      {/* Personal Performance Strip */}
      {personalStats && (
        <section className="lb-my-strip" aria-label="Your standing summary">
          <div className="lb-my-stat">
            <span>YOUR MATCHES</span>
            <strong className="ca-mono">{personalStats.matches}</strong>
          </div>
          <div className="lb-my-stat">
            <span>BOOYAH / #1 WINS</span>
            <strong className="ca-mono">{personalStats.wins}</strong>
          </div>
          <div className="lb-my-stat">
            <span>TOTAL KILLS</span>
            <strong className="ca-mono">{personalStats.kills}</strong>
          </div>
          <div className="lb-my-stat highlight">
            <span>TOTAL EARNINGS</span>
            <strong className="ca-mono">
              ₹{Number(personalStats.winnings || 0).toFixed(0)}
            </strong>
          </div>
        </section>
      )}

      {/* Search & Sort Controls */}
      <div className="lb-toolbar">
        <div className="lb-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search player IGN or Profile ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search leaderboard"
          />
        </div>

        <div className="lb-sort-tabs">
          {[
            { key: "winnings", label: "Top Earnings" },
            { key: "kills", label: "Top Fraggers" },
            { key: "wins", label: "Most #1 Wins" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`lb-sort-btn ${sortBy === tab.key ? "active" : ""}`}
              onClick={() => setSortBy(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="lb-skeleton-grid">
          <div className="ca-skeleton lb-skeleton-podium" />
          <div className="ca-skeleton lb-skeleton-table" />
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Standings Unavailable</h3>
          <p>{error}</p>
          <button type="button" className="ca-btn-primary" onClick={loadLeaderboard}>
            Retry
          </button>
        </div>
      ) : sortedBoard.length > 0 ? (
        <>
          {/* Top 3 Podium */}
          {podium.length > 0 && (
            <section className="lb-podium-grid">
              {podium.map((player, index) => {
                const isMe = String(player.profileId) === String(profileId);
                return (
                  <article
                    key={player.profileId}
                    className={`lb-podium-card rank-${index + 1} ${isMe ? "is-me" : ""}`}
                  >
                    <div className="lb-podium-rank ca-mono">
                      {index === 0 ? <Crown size={18} /> : `#${index + 1}`}
                    </div>
                    <h2 className="lb-podium-name">{player.name}</h2>
                    <div className="lb-podium-metrics">
                      <div>
                        <span>EARNINGS</span>
                        <strong className="ca-mono">₹{player.winnings.toFixed(0)}</strong>
                      </div>
                      <div>
                        <span>KILLS</span>
                        <strong className="ca-mono">{player.kills}</strong>
                      </div>
                      <div>
                        <span>WINS</span>
                        <strong className="ca-mono">{player.wins}</strong>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}

          {/* Standings Table */}
          <div className="lb-table-card">
            <div className="lb-table-scroll">
              <table className="lb-table">
                <thead>
                  <tr>
                    <th>RANK</th>
                    <th>PLAYER</th>
                    <th>MATCHES</th>
                    <th>#1 WINS</th>
                    <th>KILLS</th>
                    <th>WINNINGS</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedBoard.map((player, idx) => {
                    const isMe = String(player.profileId) === String(profileId);
                    return (
                      <tr key={player.profileId} className={isMe ? "is-me-row" : ""}>
                        <td className="ca-mono lb-rank-col">#{idx + 1}</td>
                        <td>
                          <div className="lb-player-cell">
                            <strong>{player.name}</strong>
                            {isMe && <span className="lb-you-tag">YOU</span>}
                          </div>
                        </td>
                        <td className="ca-mono">{player.matches}</td>
                        <td className="ca-mono">{player.wins}</td>
                        <td className="ca-mono">
                          <span className="lb-kills-cell">
                            <Crosshair size={13} />
                            {player.kills}
                          </span>
                        </td>
                        <td className="ca-mono lb-win-val">
                          ₹{player.winnings.toFixed(0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Trophy size={24} />
          </div>
          <h3>No Verified Standings Available Yet</h3>
          <p>
            Official leaderboard rankings populate automatically once completed tournament scoreboards are published.
          </p>
          <Link to="/tournaments" className="ca-btn-primary">
            Join a Tournament
          </Link>
        </div>
      )}
    </div>
  );
};

export default Leaderboard;
