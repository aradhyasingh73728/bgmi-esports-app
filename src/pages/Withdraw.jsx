import React, { useEffect, useMemo, useState, useCallback } from "react";
import axios from "axios";
import { useNavigate, Link } from "react-router-dom";
import confetti from "canvas-confetti";
import {
  ArrowDownCircle,
  Landmark,
  ShieldCheck,
  ShieldAlert,
  History,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../supabaseClient";
import { useToast } from "../context/ToastContext";
import {
  getStoredSession,
  getAuthHeaders,
  clearStoredSession,
} from "../utils/security";
import "./Withdraw.css";

const USER_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5001"
    : "https://user-register-server-5001.onrender.com";

const BALANCE_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5002"
    : "https://deposit-and-join-tournament-server-5002.onrender.com";

const WALLET_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5003"
    : "https://withdraw-server-3.onrender.com";

const Withdraw = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(0);
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingWithdraw, setLoadingWithdraw] = useState(false);
  const [error, setError] = useState("");
  const [bankVerified, setBankVerified] = useState(false);
  const [bankCheckMode, setBankCheckMode] = useState("unverified");
  const [successData, setSuccessData] = useState(null);

  const launchConfetti = useCallback(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    confetti({
      particleCount: 90,
      spread: 90,
      startVelocity: 45,
      origin: { x: 0.5, y: 0.55 },
      colors: ["#f32636", "#fbbf24", "#ffffff"],
      zIndex: 99999,
    });
  }, []);

  const fetchRealBalance = useCallback(async (profileId) => {
    const encoded = encodeURIComponent(profileId);
    for (const base of [BALANCE_API, USER_API]) {
      try {
        const res = await axios.get(`${base}/api/my-balance?profileId=${encoded}`, {
          timeout: 6000,
          headers: getAuthHeaders({ Accept: "application/json" }),
        });
        if (res.data && typeof res.data.balance !== "undefined") {
          return Number(res.data.balance || 0);
        }
      } catch {
        // try next balance service
      }
    }
    return 0;
  }, []);

  const initWithdraw = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const parsed = getStoredSession();
      if (!parsed?.profile_id) {
        clearStoredSession();
        navigate("/login", { replace: true });
        return;
      }

      setUser(parsed);

      if (isSupabaseConfigured) {
        const { data: bank, error: bankErr } = await supabase
          .from("user_bank_details")
          .select("is_verified, is_active")
          .eq("user_id", parsed.profile_id)
          .eq("is_active", true)
          .maybeSingle();

        if (bankErr) {
          setError("Bank verification lookup failed.");
          return;
        }

        if (!bank?.is_verified || !bank?.is_active) {
          setBankVerified(false);
          setBankCheckMode("unverified");
          setError("Bank account not verified. Save your bank details first.");
          return;
        }

        setBankVerified(true);
        setBankCheckMode("verified");

        const { data: userBalance, error: balanceErr } = await supabase
          .from("registeruser")
          .select("balance")
          .eq("profile_id", parsed.profile_id)
          .single();

        if (userBalance && !balanceErr) {
          setBalance(Number(userBalance.balance || 0));
        } else {
          setBalance(await fetchRealBalance(parsed.profile_id));
        }
      } else {
        // Authoritative verification happens on WALLET_API (/api/withdraw-request)
        setBankVerified(true);
        setBankCheckMode("server");
        setBalance(await fetchRealBalance(parsed.profile_id));
      }
    } catch (err) {
      setError("Setup failed: " + err.message);
    } finally {
      setLoading(false);
    }
  }, [navigate, fetchRealBalance]);

  useEffect(() => {
    initWithdraw();
  }, [initWithdraw]);

  const numericAmount = useMemo(() => Number(amount || 0), [amount]);

  const handleWithdraw = async (e) => {
    e.preventDefault();

    if (!bankVerified) {
      toast.warning("Please save and verify your bank details first.");
      navigate("/bank-details");
      return;
    }

    if (numericAmount < 100) {
      setError("Minimum withdrawal is ₹100.");
      return;
    }

    if (numericAmount > balance) {
      setError("Insufficient wallet balance.");
      return;
    }

    setLoadingWithdraw(true);
    setError("");

    try {
      const res = await axios.post(
        `${WALLET_API}/api/withdraw-request`,
        {
          profile_id: user.profile_id,
          amount: numericAmount,
        },
        {
          timeout: 10000,
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
        }
      );

      if (res.data?.success) {
        setSuccessData({
          amount: numericAmount,
          withdrawId: res.data.withdraw_id,
        });
        launchConfetti();
        setAmount("");
        toast.success("Withdrawal request submitted.");
        await initWithdraw();

        window.setTimeout(() => {
          navigate("/withdraw-history", { replace: true });
        }, 3000);
      } else {
        setError(res.data?.error || "Withdrawal request failed.");
      }
    } catch (err) {
      const errorData = err.response?.data;
      if (errorData?.needBank) {
        toast.warning("Please add your bank details before withdrawing.");
        navigate("/bank-details");
      } else {
        setError(errorData?.error || "Withdrawal server unavailable.");
      }
    } finally {
      setLoadingWithdraw(false);
    }
  };

  return (
    <div className="ca-page-shell withdraw-container">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <ArrowDownCircle size={14} /> PAYOUT SETTLEMENT
          </span>
          <h1 className="ca-page-title">Withdraw Funds</h1>
          <p className="ca-page-subtitle">
            Transfer eligible wallet winnings directly to your verified bank account.
          </p>
        </div>

        <Link to="/withdraw-history" className="ca-btn-secondary">
          <History size={15} />
          <span>Withdraw History</span>
        </Link>
      </header>

      {loading ? (
        <div className="ca-skeleton withdraw-skeleton" />
      ) : (
        <section className="withdraw-card">
          {/* Bank Status */}
          <div className={`bank-status ${bankCheckMode}`}>
            <div className="bank-status-left">
              {bankVerified ? <ShieldCheck size={18} /> : <ShieldAlert size={18} />}
              <div>
                <strong>
                  {bankCheckMode === "verified"
                    ? "Bank Account Verified"
                    : bankCheckMode === "server"
                    ? "Server Bank Verification Active"
                    : "Bank Verification Required"}
                </strong>
                <span>
                  {bankCheckMode === "verified"
                    ? "Your beneficiary account is active for payouts."
                    : bankCheckMode === "server"
                    ? "Your saved bank account is verified by the payout server when submitting."
                    : "Save your bank account & IFSC details to unlock withdrawals."}
                </span>
              </div>
            </div>

            {!bankVerified && (
              <button
                type="button"
                className="ca-btn-primary"
                onClick={() => navigate("/bank-details")}
              >
                <Landmark size={15} />
                <span>Add Bank Details</span>
              </button>
            )}
          </div>

          {/* Available Balance */}
          <div className="balance-display">
            <span>AVAILABLE BALANCE</span>
            <strong className="ca-mono">
              ₹{balance.toLocaleString("en-IN")}
            </strong>
          </div>

          <form onSubmit={handleWithdraw} className="withdraw-form">
            <label htmlFor="withdraw-amount">Withdrawal Amount (Min ₹100)</label>
            <input
              id="withdraw-amount"
              type="number"
              placeholder="Enter amount (e.g. 500)"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="100"
              max={balance}
              step="1"
              className="amount-input ca-mono"
              disabled={!bankVerified || loadingWithdraw || !!successData}
            />

            <div className="withdraw-presets">
              {[100, 250, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className="withdraw-preset-btn ca-mono"
                  disabled={!bankVerified || preset > balance || loadingWithdraw}
                  onClick={() => setAmount(String(preset))}
                >
                  ₹{preset}
                </button>
              ))}
            </div>

            {error && (
              <div className="withdraw-error-box" role="alert">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={
                !bankVerified ||
                loadingWithdraw ||
                !!successData ||
                numericAmount < 100 ||
                numericAmount > balance
              }
              className="ca-btn-primary withdraw-submit-btn"
            >
              {loadingWithdraw
                ? "Processing Withdrawal..."
                : `Withdraw ₹${numericAmount > 0 ? numericAmount.toLocaleString("en-IN") : 0}`}
            </button>
          </form>
        </section>
      )}

      {successData && (
        <div className="withdraw-success-overlay">
          <div className="withdraw-success-box">
            <div className="withdraw-success-icon">
              <CheckCircle2 size={36} />
            </div>
            <h2>Withdrawal Submitted</h2>
            <div className="withdraw-success-amount ca-mono">
              ₹{successData.amount.toLocaleString("en-IN")}
            </div>
            <p>Your payout request has been queued for processing.</p>
            <div className="withdraw-success-id ca-mono">
              Request ID: {successData.withdrawId || "Generated"}
            </div>
            <span className="withdraw-success-note">
              Redirecting to Withdraw History...
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default Withdraw;
