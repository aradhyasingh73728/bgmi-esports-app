import React, { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
  QrCode,
  ArrowLeft,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { buildUpiUri } from "../utils/upi";
import {
  getStoredSession,
  getAuthToken,
  clearStoredSession,
} from "../utils/security";
import "./DepositQR.css";

const DEPOSIT_API =
  window.location.hostname === "localhost"
    ? "http://localhost:5002"
    : "https://deposit-and-join-tournament-server-5002.onrender.com";

const ALLOWED_DEPOSIT_AMOUNTS = [50, 100, 200, 300, 400, 500, 1000, 5000];

export default function DepositQR() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  const [amount, setAmount] = useState(0);
  const [profileId, setProfileId] = useState("");
  const [utr, setUtr] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const upiUri = useMemo(() => buildUpiUri(amount), [amount]);

  useEffect(() => {
    const selectedAmount = Number(location.state?.amount);

    if (
      !Number.isInteger(selectedAmount) ||
      !ALLOWED_DEPOSIT_AMOUNTS.includes(selectedAmount)
    ) {
      navigate("/deposit", { replace: true });
      return;
    }

    setAmount(selectedAmount);

    const session = getStoredSession();
    const realProfileId = session?.profile_id || session?.user?.profile_id;
    const token = getAuthToken();

    if (!session || !realProfileId || !token) {
      toast.warning("Session expired. Please sign in again.");
      clearStoredSession();
      navigate("/login", { replace: true });
      return;
    }

    setProfileId(String(realProfileId).trim());
  }, [location.state, navigate, toast]);

  const isValidUtr = /^\d{12}$/.test(utr);

  const handleSubmit = async () => {
    const token = getAuthToken();
    if (!profileId || !token) {
      toast.error("Session expired. Please sign in again.");
      clearStoredSession();
      navigate("/login", { replace: true });
      return;
    }

    if (
      !Number.isInteger(amount) ||
      !ALLOWED_DEPOSIT_AMOUNTS.includes(amount)
    ) {
      toast.error("Invalid deposit amount.");
      navigate("/deposit");
      return;
    }

    const cleanUtr = utr.trim();
    if (!/^\d{12}$/.test(cleanUtr)) {
      toast.error("Enter a valid 12-digit UTR number.");
      return;
    }

    if (loading) return;

    setLoading(true);

    try {
      const response = await fetch(`${DEPOSIT_API}/api/deposit`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          amount,
          utr: cleanUtr,
        }),
      });

      const data = await response.json().catch(() => null);
      if (!data) {
        throw new Error("Invalid server response.");
      }

      if (response.status === 401) {
        clearStoredSession();
        toast.error(data?.message || "Session expired. Please sign in again.");
        navigate("/login", { replace: true });
        return;
      }

      if (!response.ok || data?.success !== true) {
        throw new Error(data?.message || "Deposit request failed.");
      }

      setSuccess(true);
      toast.success("Deposit request submitted for verification.");

      window.setTimeout(() => {
        navigate("/deposit-history", { replace: true });
      }, 2000);
    } catch (error) {
      toast.error(error?.message || "Deposit failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="ca-page-shell qr-success">
        <div className="qr-success-card">
          <div className="qr-success-icon">
            <CheckCircle2 size={36} />
          </div>
          <h2>Deposit Request Submitted</h2>
          <p className="ca-mono">
            ₹{amount.toLocaleString("en-IN")} · Pending Verification
          </p>
          <span className="qr-success-utr ca-mono">UTR: {utr}</span>
          <p className="qr-redirect-note">Redirecting to Deposit History...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ca-page-shell qr-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <QrCode size={14} /> UPI CHECKOUT
          </span>
          <h1 className="ca-page-title">
            Pay ₹{amount.toLocaleString("en-IN")}
          </h1>
          <p className="ca-page-subtitle">
            Scan the QR with any UPI app, complete payment, then submit your 12-digit UTR below.
          </p>
        </div>

        <Link to="/deposit" className="ca-btn-secondary">
          <ArrowLeft size={15} />
          <span>Change Amount</span>
        </Link>
      </header>

      <div className="qr-grid">
        {/* QR Display Card */}
        <section className="qr-image-section">
          <div className="qr-image-wrapper">
            {upiUri ? (
              <QRCodeSVG
                value={upiUri}
                size={230}
                level="M"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#090909"
                className="payment-qr-image"
              />
            ) : (
              <p>QR could not be generated.</p>
            )}
          </div>

          <p className="qr-payment-text ca-mono">
            Scan QR to Pay ₹{amount.toLocaleString("en-IN")}
          </p>
          <span className="qr-payment-note">
            Supported: GPay, PhonePe, Paytm, BHIM & all UPI apps
          </span>
        </section>

        {/* UTR Submission Card */}
        <section className="qr-utr-card">
          <div className="utr-section">
            <label htmlFor="utr-input">12-Digit UTR / Reference Number</label>
            <input
              id="utr-input"
              type="text"
              value={utr}
              maxLength={12}
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 412345678901"
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, "").slice(0, 12);
                setUtr(value);
              }}
              disabled={loading}
            />

            {utr.length > 0 && utr.length < 12 && (
              <p className="utr-hint">
                <AlertCircle size={14} />
                <span>Enter all 12 digits ({utr.length}/12)</span>
              </p>
            )}

            {isValidUtr && (
              <p className="utr-success">
                <CheckCircle2 size={14} />
                <span>UTR format is valid</span>
              </p>
            )}
          </div>

          <button
            type="button"
            className="ca-btn-primary submit-btn"
            disabled={
              loading ||
              !profileId ||
              !isValidUtr ||
              !ALLOWED_DEPOSIT_AMOUNTS.includes(amount)
            }
            onClick={handleSubmit}
          >
            {loading ? "Submitting Request..." : "Confirm & Submit UTR"}
          </button>

          <p className="qr-security-note">
            <ShieldCheck size={15} />
            <span>
              Your deposit request is verified by operations and credited directly to your wallet.
            </span>
          </p>
        </section>
      </div>
    </div>
  );
}