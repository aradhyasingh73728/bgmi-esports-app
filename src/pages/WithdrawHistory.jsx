import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  History,
  ArrowDownCircle,
  ArrowUpRight,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Copy,
  Check,
  User,
  CalendarClock,
  Hash,
  Landmark,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import {
  getStoredSession,
  getAuthHeaders,
  clearStoredSession,
} from "../utils/security";
import "./WithdrawHistory.css";

const WITHDRAW_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5003"
    : "https://withdraw-server-3.onrender.com";

const formatIndianTime = (utcDate) => {
  if (!utcDate) return "—";
  const date = new Date(utcDate);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const WithdrawHistory = () => {
  const [withdraws, setWithdraws] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");
  const navigate = useNavigate();
  const toast = useToast();

  const loadWithdraws = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        if (!silent) setError("");

        const session = getStoredSession();
        const profileId = String(session?.profile_id || "").trim();

        if (!session || !profileId) {
          clearStoredSession();
          navigate("/login", { replace: true });
          return;
        }

        const res = await fetch(
          `${WITHDRAW_API}/api/withdraw-history?profileId=${encodeURIComponent(
            profileId
          )}`,
          {
            method: "GET",
            headers: getAuthHeaders({ Accept: "application/json" }),
            cache: "no-store",
          }
        );

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || data?.message || `HTTP ${res.status}`);
        }

        const myWithdraws = Array.isArray(data?.withdraws)
          ? [...data.withdraws]
          : [];
        myWithdraws.sort(
          (a, b) =>
            new Date(b?.created_at || 0) - new Date(a?.created_at || 0)
        );

        setWithdraws(myWithdraws);
        setError("");
      } catch (err) {
        if (!silent) {
          setWithdraws([]);
          setError(err.message || "Failed to load withdraw history.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    loadWithdraws(false);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadWithdraws(true);
      }
    }, 15000);

    const onFocusOrOnline = () => {
      if (document.visibilityState === "visible") {
        loadWithdraws(true);
      }
    };

    document.addEventListener("visibilitychange", onFocusOrOnline);
    window.addEventListener("online", onFocusOrOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onFocusOrOnline);
      window.removeEventListener("online", onFocusOrOnline);
    };
  }, [loadWithdraws]);

  const handleCopy = async (id, label = "Withdraw ID") => {
    if (!id) return;
    try {
      await navigator.clipboard.writeText(String(id));
      setCopiedId(String(id));
      toast.success(`${label} copied`);
      window.setTimeout(() => setCopiedId(""), 1800);
    } catch {
      toast.info(`${label}: ${id}`);
    }
  };

  const normalizeStatus = (status) =>
    String(status || "pending").trim().toLowerCase();

  const filteredWithdraws = withdraws.filter((w) =>
    filter === "all" ? true : normalizeStatus(w?.status) === filter
  );

  const getStatusCount = (status) =>
    withdraws.filter((w) => normalizeStatus(w?.status) === status).length;

  return (
    <div className="ca-page-shell withdraw-history-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <History size={14} /> PAYOUT LEDGER
          </span>
          <h1 className="ca-page-title">Withdraw History</h1>
          <p className="ca-page-subtitle">
            Review payout requests, bank processing statuses, and request IDs.
          </p>
        </div>

        <div className="withdraw-header-actions">
          <button
            type="button"
            className="ca-btn-secondary"
            onClick={() => loadWithdraws(false)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "ca-spin-icon" : ""} />
            <span>{loading ? "Syncing" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/withdraw")}
          >
            <ArrowDownCircle size={15} />
            <span>New Withdraw</span>
          </button>
        </div>
      </header>

      <div className="withdraw-filter-tabs" role="tablist" aria-label="Filter withdrawals by status">
        {[
          { key: "all", label: `All (${withdraws.length})` },
          { key: "pending", label: `Pending (${getStatusCount("pending")})` },
          { key: "approved", label: `Approved (${getStatusCount("approved")})` },
          { key: "rejected", label: `Rejected (${getStatusCount("rejected")})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            className={`withdraw-filter-tab ${filter === tab.key ? "active" : ""}`}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="withdraw-history-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ca-skeleton withdraw-hist-skeleton" />
          ))}
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Withdrawals</h3>
          <p>{error}</p>
          <button type="button" className="ca-btn-primary" onClick={() => loadWithdraws(false)}>
            Retry
          </button>
        </div>
      ) : filteredWithdraws.length === 0 ? (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <History size={24} />
          </div>
          <h3>No {filter === "all" ? "" : filter} Withdraw Requests</h3>
          <p>Submit a withdrawal request once your wallet balance reaches ₹100.</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/withdraw")}
          >
            <ArrowDownCircle size={15} />
            <span>Request Withdraw</span>
          </button>
        </div>
      ) : (
        <div className="withdraw-history-list">
          {filteredWithdraws.map((w, index) => {
            const amount = Number(w?.withdraw_amount ?? w?.amount ?? 0);
            const rawStatus = String(w?.status || "pending").toLowerCase();
            const status = ["approved", "pending", "rejected"].includes(rawStatus)
              ? rawStatus
              : "pending";
            const withdrawId = w?.withdraw_id || w?.id || "";
            const displayName = w?.profile_name || w?.user_name || "Player";
            const destination =
              w?.upi_id ||
              (w?.bank_name
                ? `${w.bank_name}${
                    w.account_number
                      ? ` ••${String(w.account_number).slice(-4)}`
                      : ""
                  }`
                : "");

            return (
              <motion.article
                key={w?.id || w?.withdraw_id || index}
                className={`withdraw-history-card status-${status}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.2) }}
              >
                <div className="withdraw-card-top">
                  <div className="withdraw-card-title-group">
                    <div className={`withdraw-type-icon ${status}`}>
                      <ArrowUpRight size={19} />
                    </div>
                    <div>
                      <span className="withdraw-type-kicker">WALLET WITHDRAWAL</span>
                      <div className="withdraw-amount ca-mono">
                        -₹{amount.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  <div className={`withdraw-status-badge-large ${status}`}>
                    {status === "approved" ? (
                      <>
                        <CheckCircle2 size={14} />
                        <span>Approved</span>
                      </>
                    ) : status === "rejected" ? (
                      <>
                        <XCircle size={14} />
                        <span>Rejected</span>
                      </>
                    ) : (
                      <>
                        <Clock size={14} />
                        <span>Pending</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="withdraw-detail-grid">
                  <div className="withdraw-detail-cell">
                    <span className="withdraw-detail-label">
                      <User size={12} /> Player
                    </span>
                    <strong className="withdraw-detail-value">{displayName}</strong>
                  </div>

                  <div className="withdraw-detail-cell">
                    <span className="withdraw-detail-label">
                      <CalendarClock size={12} /> Requested (IST)
                    </span>
                    <strong className="withdraw-detail-value">
                      {formatIndianTime(w?.created_at || w?.date)}
                    </strong>
                  </div>

                  <div className="withdraw-detail-cell">
                    <span className="withdraw-detail-label">
                      <Hash size={12} /> Request ID
                    </span>
                    <div className="withdraw-id-copy-row">
                      <strong className="withdraw-detail-value ca-mono">
                        {withdrawId ? String(withdrawId).slice(0, 16) : "—"}
                      </strong>
                      {withdrawId && (
                        <button
                          type="button"
                          className="withdraw-copy-btn"
                          onClick={() => handleCopy(withdrawId, "Withdraw ID")}
                          aria-label="Copy Withdraw Request ID"
                        >
                          {copiedId === String(withdrawId) ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {destination && (
                    <div className="withdraw-detail-cell">
                      <span className="withdraw-detail-label">
                        <Landmark size={12} /> Destination
                      </span>
                      <strong className="withdraw-detail-value ca-mono">
                        {destination}
                      </strong>
                    </div>
                  )}
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default WithdrawHistory;