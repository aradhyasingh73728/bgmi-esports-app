import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Wallet as WalletIcon,
  PlusCircle,
  ArrowDownCircle,
  History,
  Receipt,
  Landmark,
  Trophy,
  TrendingUp,
  Clock,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { getStoredSession, getAuthToken } from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import {
  fetchRegisterUserWalletBalance,
  fetchSoloWalletLedger,
} from "../utils/soloPrize";
import "./Wallet.css";

const USER_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5001"
    : "https://user-register-server-5001.onrender.com";

const DEPOSIT_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5002"
    : "https://deposit-and-join-tournament-server-5002.onrender.com";

const Wallet = () => {
  const navigate = useNavigate();

  const [balance, setBalance] = useState(0);
  const [supabaseBalance, setSupabaseBalance] = useState(null);
  const [deposits, setDeposits] = useState([]);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [ledgerAvailable, setLedgerAvailable] = useState(true);
  const [user] = useState(() => getStoredSession());
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const refreshIntervalRef = useRef(null);

  const profileId = user?.profile_id || user?.user?.profile_id || "";

  const loadSupabaseBalance = useCallback(async () => {
    if (!profileId) return null;
    try {
      const safeBalance = await fetchRegisterUserWalletBalance(profileId);
      if (safeBalance !== null) {
        setSupabaseBalance(safeBalance);
        localStorage.setItem("wallet_balance", safeBalance.toString());
        return safeBalance;
      }
      return null;
    } catch {
      return null;
    }
  }, [profileId]);

  const loadLedger = useCallback(async () => {
    if (!profileId) return;
    const res = await fetchSoloWalletLedger(profileId);
    setLedgerAvailable(res.available);
    if (res.available) {
      setLedgerEntries(res.entries);
    }
  }, [profileId]);

  const loadWalletBalance = useCallback(async () => {
    if (!profileId) return 0;
    try {
      const res = await axios.get(
        `${USER_API}/api/my-balance?profileId=${encodeURIComponent(profileId)}`,
        { timeout: 4000 }
      );
      const serverBalance = Number(res.data?.balance || 0);
      setBalance(serverBalance);
      return serverBalance;
    } catch {
      return 0;
    }
  }, [profileId]);

  const loadDeposits = useCallback(async () => {
    if (!profileId) return;
    try {
      const token = getAuthToken();
      if (!token) return;

      const cleanProfileId = String(profileId).trim();
      const res = await axios.get(
        `${DEPOSIT_API}/api/deposits?profileId=${encodeURIComponent(
          cleanProfileId
        )}&_=${Date.now()}`,
        {
          timeout: 5000,
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const rawDeposits = Array.isArray(res.data?.deposits)
        ? res.data.deposits
        : [];
      const myDeposits = rawDeposits.filter(
        (d) =>
          String(d?.profile_id ?? "").trim() === cleanProfileId &&
          d?.visible !== false
      );
      setDeposits([...myDeposits].reverse());
    } catch {
      // silent fail
    }
  }, [profileId]);

  const syncAll = useCallback(async () => {
    await Promise.all([
      loadSupabaseBalance(),
      loadWalletBalance(),
      loadDeposits(),
      loadLedger(),
    ]);
  }, [loadSupabaseBalance, loadWalletBalance, loadDeposits, loadLedger]);

  useEffect(() => {
    if (!profileId) {
      setIsInitialLoading(false);
      return;
    }

    let mounted = true;
    const init = async () => {
      try {
        await syncAll();
      } finally {
        if (mounted) {
          setIsInitialLoading(false);
        }
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [profileId, syncAll]);

  useEffect(() => {
    if (!profileId || isInitialLoading) return undefined;

    refreshIntervalRef.current = setInterval(() => {
      if (document.visibilityState === "visible") {
        syncAll();
      }
    }, 15000);

    const unsubUser = subscribeTableChanges({
      channelPrefix: "wallet-balance",
      table: "registeruser",
      filter: `profile_id=eq.${profileId}`,
      onEvent: () => loadSupabaseBalance(),
      onSync: (status) => {
        if (status === "resumed" || status === "online") syncAll();
      },
    });

    const unsubLedger = subscribeTableChanges({
      channelPrefix: "wallet-ledger",
      table: "wallet_ledger",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 0,
      onEvent: () => {
        loadLedger();
        loadSupabaseBalance();
      },
      onSync: (status) => {
        if (status === "resumed" || status === "online") loadLedger();
      },
    });

    return () => {
      if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current);
      unsubUser();
      unsubLedger();
    };
  }, [profileId, isInitialLoading, syncAll, loadSupabaseBalance, loadLedger]);

  useEffect(() => {
    const handleBalanceUpdate = async () => {
      await Promise.all([loadSupabaseBalance(), loadWalletBalance()]);
    };

    const handleStorage = (e) => {
      if (e.key === "balanceUpdated" || e.key === "wallet_balance") {
        handleBalanceUpdate();
      }
    };

    window.addEventListener("balanceUpdate", handleBalanceUpdate);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("balanceUpdate", handleBalanceUpdate);
      window.removeEventListener("storage", handleStorage);
    };
  }, [loadSupabaseBalance, loadWalletBalance]);

  const displayBalance = supabaseBalance !== null ? supabaseBalance : balance;

  const approvedTotal = deposits
    .filter((d) => String(d?.status || "").toLowerCase() === "approved")
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);

  const pendingCount = deposits.filter(
    (d) => String(d?.status || "").toLowerCase() === "pending"
  ).length;
  const approvedCount = deposits.filter(
    (d) => String(d?.status || "").toLowerCase() === "approved"
  ).length;

  return (
    <div className="ca-page-shell wallet-container">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <WalletIcon size={14} /> ESPORTS WALLET
          </span>
          <h1 className="ca-page-title">Wallet & Funds</h1>
          <p className="ca-page-subtitle">
            Signed in as <strong>{user?.username || "Player"}</strong> · Profile ID{" "}
            <span className="ca-mono">{profileId || "—"}</span>
          </p>
        </div>

        <button
          type="button"
          className="ca-btn-secondary"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            await syncAll();
            setSyncing(false);
          }}
        >
          <RefreshCw size={15} />
          <span>{syncing ? "Syncing..." : "Sync Balance"}</span>
        </button>
      </header>

      {/* Main Balance Hero Card */}
      <section className="balance-card">
        <div className="balance-info">
          <span className="balance-label">AVAILABLE WALLET BALANCE</span>
          {isInitialLoading ? (
            <div className="ca-skeleton" style={{ width: 170, height: 42, marginTop: 4 }} />
          ) : (
            <div className="balance-amount ca-mono">
              ₹{displayBalance.toLocaleString("en-IN")}
            </div>
          )}
          <p className="profile-id ca-mono">PLAYER ID: {profileId || "—"}</p>
        </div>

        <div className="balance-actions">
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/deposit")}
          >
            <PlusCircle size={16} />
            <span>Add Money</span>
          </button>

          <button
            type="button"
            className="ca-btn-secondary"
            onClick={() => navigate("/withdraw")}
          >
            <ArrowDownCircle size={16} />
            <span>Withdraw</span>
          </button>
        </div>
      </section>

      {/* Deposit Summary Stats */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon icon-green">
            <TrendingUp size={20} />
          </div>
          <div>
            <p>Total Approved Deposits</p>
            <strong className="ca-mono">
              ₹{approvedTotal.toLocaleString("en-IN")}
            </strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-amber">
            <Clock size={20} />
          </div>
          <div>
            <p>Pending Deposits</p>
            <strong className="ca-mono">{pendingCount}</strong>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon icon-red">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p>Approved Requests</p>
            <strong className="ca-mono">{approvedCount}</strong>
          </div>
        </div>
      </section>

      {/* Navigation Shortcuts */}
      <section className="wallet-shortcuts">
        <button
          type="button"
          className="wallet-shortcut-card"
          onClick={() => navigate("/deposit-history")}
        >
          <Receipt size={18} />
          <div>
            <strong>Deposit History</strong>
            <span>Inspect UPI requests & UTR statuses</span>
          </div>
        </button>

        <button
          type="button"
          className="wallet-shortcut-card"
          onClick={() => navigate("/withdraw-history")}
        >
          <History size={18} />
          <div>
            <strong>Withdraw History</strong>
            <span>Track payouts and bank settlements</span>
          </div>
        </button>

        <button
          type="button"
          className="wallet-shortcut-card"
          onClick={() => navigate("/bank-details")}
        >
          <Landmark size={18} />
          <div>
            <strong>Bank & UPI Details</strong>
            <span>Manage verified withdrawal beneficiary</span>
          </div>
        </button>

        <button
          type="button"
          className="wallet-shortcut-card"
          onClick={() => navigate("/winning-history")}
        >
          <Trophy size={18} />
          <div>
            <strong>Winning History</strong>
            <span>View match prizes & kill earnings</span>
          </div>
        </button>
      </section>

      {/* Solo Dynamic Prize & Refund Wallet History */}
      <section className="wallet-ledger-section">
        <div className="wallet-ledger-head">
          <div>
            <h2>Wallet History · Solo Prizes & Refunds</h2>
            <p>
              Verified credits from Solo rank payouts and manual session refunds
            </p>
          </div>
          <span className="wallet-ledger-count ca-mono">
            {ledgerEntries.length} {ledgerEntries.length === 1 ? "Entry" : "Entries"}
          </span>
        </div>

        {!ledgerAvailable ? (
          <div className="wallet-ledger-empty">
            <History size={18} />
            <span>
              Connect Supabase credentials to sync live Solo prize credits and
              manual refunds from the wallet ledger.
            </span>
          </div>
        ) : ledgerEntries.length === 0 ? (
          <div className="wallet-ledger-empty">
            <Trophy size={18} />
            <span>
              No Solo prize credits or manual refunds recorded yet. Completed
              payouts appear here automatically.
            </span>
          </div>
        ) : (
          <div className="wallet-ledger-list">
            {ledgerEntries.map((entry, idx) => {
              const entryType = String(entry.entry_type || "").toLowerCase();
              const isRefund = entryType === "solo_refund";
              const amount = Number(entry.amount ?? entry.credit_amount ?? 0);
              const createdAt = entry.created_at
                ? new Date(entry.created_at).toLocaleString("en-IN", {
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })
                : "Date unavailable";
              const reference =
                entry.description ||
                entry.note ||
                entry.match_key ||
                entry.tournament_id ||
                "Solo Match Session";

              return (
                <article
                  key={entry.id || `${entryType}-${idx}`}
                  className={`wallet-ledger-row ${
                    isRefund ? "is-refund" : "is-prize"
                  }`}
                >
                  <div className="wallet-ledger-icon">
                    {isRefund ? <RotateCcw size={17} /> : <Trophy size={17} />}
                  </div>

                  <div className="wallet-ledger-meta">
                    <div className="wallet-ledger-title-line">
                      <strong>
                        {isRefund ? "Solo Manual Refund" : "Solo Prize Credit"}
                      </strong>
                      <span
                        className={`wallet-ledger-tag ${
                          isRefund ? "tag-refund" : "tag-prize"
                        }`}
                      >
                        {entryType}
                      </span>
                    </div>
                    <span className="wallet-ledger-ref">{reference}</span>
                    <span className="wallet-ledger-date">{createdAt}</span>
                  </div>

                  <div className="wallet-ledger-amount ca-mono">
                    +{amount >= 0 ? `₹${amount.toLocaleString("en-IN")}` : `₹0`}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export default Wallet;
