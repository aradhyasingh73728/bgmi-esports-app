import React from "react";
import { Calendar, Clock, Crosshair, Trophy, KeyRound, Copy } from "lucide-react";
import { useToast } from "../context/ToastContext";
import "./MatchCard.css";

const MatchCard = ({ m }) => {
  const toast = useToast();

  if (!m) return null;

  const formatDate = (dateString) => {
    try {
      return new Date(dateString).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch {
      return "Date not available";
    }
  };

  const copyCredential = async (value, label) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.info(`${label}: ${value}`);
    }
  };

  return (
    <article className="match-card">
      <div className="match-header">
        <div className="match-title-wrapper">
          <h3 className="match-title">{m.tournamentName || "Tournament"}</h3>
          <span className={`status-badge status-${(m.status || "registered").toLowerCase()}`}>
            {m.status || "Registered"}
          </span>
        </div>
      </div>

      <div className="match-details">
        <div className="detail-row">
          <span className="detail-label">
            <Crosshair size={13} /> Mode
          </span>
          <span className="detail-value">{m.mode || "TDM"}</span>
        </div>

        {m.date && (
          <div className="detail-row">
            <span className="detail-label">
              <Calendar size={13} /> Date
            </span>
            <span className="detail-value">{m.date}</span>
          </div>
        )}

        {m.time && (
          <div className="detail-row">
            <span className="detail-label">
              <Clock size={13} /> Time
            </span>
            <span className="detail-value">{m.time}</span>
          </div>
        )}

        <div className="detail-row">
          <span className="detail-label">Entry</span>
          <span className="detail-value money ca-mono">₹{m.entryFee || 0}</span>
        </div>

        <div className="detail-row">
          <span className="detail-label">
            <Trophy size={13} /> Prize
          </span>
          <span className="detail-value prize ca-mono">₹{m.prizePool || 0}</span>
        </div>
      </div>

      <div className="card-divider" />

      <div className="player-info">
        <h4 className="player-title">Player Assignment</h4>
        <div className="detail-row">
          <span className="detail-label">Player</span>
          <span className="detail-value">{m.playerName || "Player"}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">BGMI ID</span>
          <span className="detail-value id ca-mono">{m.bgmiId || "—"}</span>
        </div>
        <div className="detail-row">
          <span className="detail-label">Joined</span>
          <span className="detail-value">{formatDate(m.joinedAt)}</span>
        </div>
      </div>

      {m.roomId && (
        <div className="room-info">
          <h4 className="room-title">
            <KeyRound size={14} /> Room Credentials
          </h4>
          <div className="detail-row">
            <span className="detail-label">Room ID</span>
            <div className="room-copy-wrap">
              <span className="detail-value room-id ca-mono">{m.roomId}</span>
              <button
                type="button"
                className="match-copy-btn"
                onClick={() => copyCredential(m.roomId, "Room ID")}
                aria-label="Copy Room ID"
              >
                <Copy size={13} />
              </button>
            </div>
          </div>
          <div className="detail-row">
            <span className="detail-label">Password</span>
            <div className="room-copy-wrap">
              <span className="detail-value room-password ca-mono">
                {m.password || "TBA"}
              </span>
              {m.password && (
                <button
                  type="button"
                  className="match-copy-btn"
                  onClick={() => copyCredential(m.password, "Room Password")}
                  aria-label="Copy Room Password"
                >
                  <Copy size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="match-footer">
        <span className="footer-note">
          {m.roomId ? "Room credentials active" : "Room ID & Password appear before match start"}
        </span>
        <div className={`status-dot status-${(m.status || "registered").toLowerCase()}`} />
      </div>
    </article>
  );
};

export default MatchCard;
