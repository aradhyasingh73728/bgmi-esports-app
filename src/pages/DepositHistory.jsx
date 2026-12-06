import React, { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Receipt,
  PlusCircle,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  ArrowDownLeft,
  Copy,
  Check,
  User,
  CalendarClock,
  Hash,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import {
  getStoredSession,
  getAuthToken,
  clearStoredSession,
} from "../utils/security";
import "./DepositHistory.css";

const DEPOSIT_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5002"
    : "https://deposit-and-join-tournament-server-5002.onrender.com";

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

const DepositHistory = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [deposits, setDeposits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState("");

  const loadDeposits = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        if (!silent) setError("");

        const session = getStoredSession();
        const profileId = session?.profile_id || session?.user?.profile_id;
        const token = getAuthToken();

        if (!session || !profileId || !token) {
          clearStoredSession();
          setDeposits([]);
          navigate("/login", { replace: true });
          return;
        }

        const cleanProfileId = String(profileId).trim();
        const url = `${DEPOSIT_API}/api/deposits?profileId=${encodeURIComponent(
          cleanProfileId
        )}&_=${Date.now()}`;

        const response = await fetch(url, {
          method: "GET",
          cache: "no-store",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.status === 401) {
          clearStoredSession();
          setDeposits([]);
          navigate("/login", { replace: true });
          return;
        }

        if (!response.ok) {
          throw new Error(`Server error (${response.status})`);
        }

        const data = await response.json().catch(() => {
          throw new Error("Invalid server response.");
        });

        let allDeposits = Array.isArray(data?.deposits) ? data.deposits : [];

        allDeposits = allDeposits.filter((deposit) => {
          const depositProfileId = String(deposit?.profile_id ?? "").trim();
          return depositProfileId === cleanProfileId && deposit?.visible !== false;
        });

        allDeposits.sort(
          (a, b) => new Date(b?.date || 0).getTime() - new Date(a?.date || 0).getTime()
        );

        setDeposits(allDeposits);
        setError("");
      } catch (err) {
        if (!silent) {
          setError(err?.message || "Failed to load deposit history.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [navigate]
  );

  useEffect(() => {
    loadDeposits(false);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        loadDeposits(true);
      }
    }, 15000);

    const onFocusOrOnline = () => {
      if (document.visibilityState === "visible") {
        loadDeposits(true);
      }
    };

    document.addEventListener("visibilitychange", onFocusOrOnline);
    window.addEventListener("online", onFocusOrOnline);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onFocusOrOnline);
      window.removeEventListener("online", onFocusOrOnline);
    };
  }, [loadDeposits]);

  const handleCopy = async (id, label = "Deposit ID") => {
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

  const filteredDeposits = deposits.filter((deposit) =>
    filter === "all" ? true : normalizeStatus(deposit?.status) === filter
  );

  const getStatusCount = (status) =>
    deposits.filter((deposit) => normalizeStatus(deposit?.status) === status).length;

  return (
    <div className="ca-page-shell deposit-history-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Receipt size={14} /> TRANSACTION LEDGER
          </span>
          <h1 className="ca-page-title">Deposit History</h1>
          <p className="ca-page-subtitle">
            Track UPI deposit requests, verification status, and reference IDs.
          </p>
        </div>

        <div className="deposit-header-actions">
          <button
            type="button"
            className="ca-btn-secondary"
            onClick={() => loadDeposits(false)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "ca-spin-icon" : ""} />
            <span>{loading ? "Syncing" : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/deposit")}
          >
            <PlusCircle size={15} />
            <span>Add Money</span>
          </button>
        </div>
      </header>

      <div className="deposit-filter-tabs" role="tablist" aria-label="Filter deposits by status">
        {[
          { key: "all", label: `All (${deposits.length})` },
          { key: "pending", label: `Pending (${getStatusCount("pending")})` },
          { key: "approved", label: `Approved (${getStatusCount("approved")})` },
          { key: "rejected", label: `Rejected (${getStatusCount("rejected")})` },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={filter === tab.key}
            className={`deposit-filter-tab ${filter === tab.key ? "active" : ""}`}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="deposit-history-list">
          {[1, 2, 3].map((i) => (
            <div key={i} className="ca-skeleton deposit-skeleton" />
          ))}
        </div>
      ) : error ? (
        <div className="ca-error-state">
          <div className="ca-empty-icon">
            <AlertTriangle size={24} />
          </div>
          <h3>Unable to Load Deposits</h3>
          <p>{error}</p>
          <button type="button" className="ca-btn-primary" onClick={() => loadDeposits(false)}>
            Retry
          </button>
        </div>
      ) : filteredDeposits.length === 0 ? (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Receipt size={24} />
          </div>
          <h3>No {filter === "all" ? "" : filter} Deposits Found</h3>
          <p>Submit a UPI deposit to fund your Crimson Arena wallet.</p>
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/deposit")}
          >
            <PlusCircle size={15} />
            <span>Add Money</span>
          </button>
        </div>
      ) : (
        <div className="deposit-history-list">
          {filteredDeposits.map((deposit, index) => {
            const rawStatus = String(deposit?.status || "pending").toLowerCase();
            const status = ["approved", "pending", "rejected"].includes(rawStatus)
              ? rawStatus
              : "pending";
            const refId = deposit?.deposit_id || deposit?.id || "";
            const utrRef = deposit?.utr || deposit?.utr_number || "";
            const amount = Number(deposit?.amount || 0);

            return (
              <motion.article
                key={deposit?.id || deposit?.deposit_id || index}
                className={`deposit-history-card status-${status}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(index * 0.04, 0.2) }}
              >
                <div className="deposit-card-top">
                  <div className="deposit-card-title-group">
                    <div className={`deposit-type-icon ${status}`}>
                      <ArrowDownLeft size={19} />
                    </div>
                    <div>
                      <span className="deposit-type-kicker">UPI WALLET DEPOSIT</span>
                      <div className="deposit-amount ca-mono">
                        +₹{amount.toLocaleString("en-IN")}
                      </div>
                    </div>
                  </div>

                  <div className={`deposit-status-badge-large ${status}`}>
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

                <div className="deposit-detail-grid">
                  <div className="deposit-detail-cell">
                    <span className="deposit-detail-label">
                      <User size={12} /> Account Holder
                    </span>
                    <strong className="deposit-detail-value">
                      {deposit?.name || "Account Holder"}
                    </strong>
                  </div>

                  <div className="deposit-detail-cell">
                    <span className="deposit-detail-label">
                      <CalendarClock size={12} /> Submitted (IST)
                    </span>
                    <strong className="deposit-detail-value">
                      {formatIndianTime(deposit?.date)}
                    </strong>
                  </div>

                  <div className="deposit-detail-cell">
                    <span className="deposit-detail-label">
                      <Hash size={12} /> Reference ID
                    </span>
                    <div className="deposit-id-copy-row">
                      <strong className="deposit-detail-value ca-mono">
                        {refId ? String(refId) : "—"}
                      </strong>
                      {refId && (
                        <button
                          type="button"
                          className="deposit-copy-btn"
                          onClick={() => handleCopy(refId, "Deposit ID")}
                          aria-label="Copy Deposit Reference ID"
                        >
                          {copiedId === String(refId) ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {utrRef && (
                    <div className="deposit-detail-cell">
                      <span className="deposit-detail-label">
                        <Receipt size={12} /> UTR Number
                      </span>
                      <div className="deposit-id-copy-row">
                        <strong className="deposit-detail-value ca-mono">
                          {String(utrRef)}
                        </strong>
                        <button
                          type="button"
                          className="deposit-copy-btn"
                          onClick={() => handleCopy(utrRef, "UTR Number")}
                          aria-label="Copy UTR Number"
                        >
                          {copiedId === String(utrRef) ? (
                            <Check size={13} />
                          ) : (
                            <Copy size={13} />
                          )}
                        </button>
                      </div>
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

export default DepositHistory;