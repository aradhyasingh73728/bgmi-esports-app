import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  Mail,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import "./Auth.css";
import "./ForgotPassword.css";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "[::1]";

const API_URL = isLocalhost
  ? "http://localhost:5001"
  : process.env.REACT_APP_API_URL ||
    "https://user-register-server-5001.onrender.com";

const RESEND_SECONDS = 60;
const EMAIL_HINT_KEY = "bgmi_email_hint";

const getEmailHint = () => {
  try {
    return sessionStorage.getItem(EMAIL_HINT_KEY) || "";
  } catch {
    return "";
  }
};

const saveEmailHint = (value) => {
  try {
    const clean = String(value || "").toLowerCase().trim();
    if (clean) {
      sessionStorage.setItem(EMAIL_HINT_KEY, clean);
    } else {
      sessionStorage.removeItem(EMAIL_HINT_KEY);
    }
  } catch {
    // Ignore storage error
  }
};

const ForgotPassword = () => {
  const [email, setEmail] = useState(() => getEmailHint());
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendTimer, setResendTimer] = useState(0);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const timer = setTimeout(() => setResendTimer((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendTimer]);

  const handleEmailChange = (e) => {
    const value = e.target.value;
    setEmail(value);
    saveEmailHint(value);
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    const cleanEmail = email.toLowerCase().trim();

    try {
      const res = await fetch(`${API_URL}/api/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not send OTP");
      }

      setEmail(cleanEmail);
      saveEmailHint(cleanEmail);
      setStep(2);
      setResendTimer(RESEND_SECONDS);
      setSuccess(`Reset OTP sent to ${cleanEmail}`);
    } catch (err) {
      setError(err.message || "Could not send reset OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (otp.length !== 6) {
      setError("Please enter the 6-digit OTP.");
      return;
    }

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          otp: otp.trim(),
          newPassword: newPassword.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Password reset failed");
      }

      saveEmailHint(email);
      setSuccess("Password reset successfully. You can now sign in.");
      setStep(3);
      setOtp("");
      setNewPassword("");
      setConfirmPassword("");
      setShowPassword(false);
    } catch (err) {
      setError(err.message || "Password reset failed");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendTimer > 0 || resendLoading) return;
    setError("");
    setSuccess("");
    setResendLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.toLowerCase().trim() }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not resend OTP");
      }

      setOtp("");
      setResendTimer(RESEND_SECONDS);
      setSuccess("New reset OTP sent to your email.");
    } catch (err) {
      setError(err.message || "Could not resend OTP");
    } finally {
      setResendLoading(false);
    }
  };

  const passwordTooShort = newPassword.length > 0 && newPassword.length < 8;
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const passwordsDiffer =
    confirmPassword.length > 0 && newPassword !== confirmPassword;

  return (
    <div className="forgot-wrapper">
      <motion.div
        className="forgot-container"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
      >
        <div className="forgot-header">
          <div className="forgot-logo">
            {step === 3 ? <CheckCircle2 size={24} /> : <ShieldCheck size={24} />}
          </div>

          <h2 className="forgot-title">
            {step === 1 && "Reset Access"}
            {step === 2 && "Create Password"}
            {step === 3 && "Password Updated"}
          </h2>

          <p className="forgot-subtitle">
            {step === 1 && "Enter your registered email to receive an OTP"}
            {step === 2 && "Verify OTP and set a strong new password"}
            {step === 3 && "Your new password is ready to use"}
          </p>
        </div>

        <div className="forgot-steps" aria-hidden="true">
          {[1, 2, 3].map((number) => (
            <React.Fragment key={number}>
              <div
                className={`forgot-step-dot ${step === number ? "active" : ""} ${
                  step > number ? "done" : ""
                }`}
              >
                {step > number ? "✓" : number}
              </div>
              {number < 3 && (
                <div className={`forgot-step-line ${step > number ? "done" : ""}`} />
              )}
            </React.Fragment>
          ))}
        </div>

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="auth-alert auth-alert-success" role="status">
            <CheckCircle2 size={16} />
            <span>{success}</span>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleSendOtp}>
            <div className="forgot-input-group">
              <div className="auth-field-wrap">
                <Mail size={16} className="auth-field-icon" />
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  className="auth-input"
                  placeholder="Registered Email"
                  value={email}
                  onChange={handleEmailChange}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <button type="submit" className="forgot-button" disabled={loading}>
              {loading ? "Sending OTP..." : "Send Reset OTP"}
            </button>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleResetPassword}>
            <div className="forgot-email-display">
              <span>OTP sent to</span>
              <strong>{email}</strong>
            </div>

            <div className="forgot-input-group">
              <div className="auth-field-wrap">
                <KeyRound size={16} className="auth-field-icon" />
                <input
                  type="text"
                  name="otp"
                  className="auth-input forgot-otp-input ca-mono"
                  placeholder="6-Digit OTP"
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  required
                />
              </div>
            </div>

            <div className="forgot-input-group">
              <div className="auth-field-wrap">
                <Lock size={16} className="auth-field-icon" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="new-password"
                  className="auth-input auth-input-pw"
                  placeholder="New Password (8+ chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {passwordTooShort && (
              <p className="forgot-hint forgot-hint-bad">Use at least 8 characters</p>
            )}

            <div className="forgot-input-group">
              <div className="auth-field-wrap">
                <Lock size={16} className="auth-field-icon" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="confirm-new-password"
                  className="auth-input"
                  placeholder="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </div>
            </div>

            {passwordsMatch && (
              <p className="forgot-hint forgot-hint-good">Passwords match</p>
            )}
            {passwordsDiffer && (
              <p className="forgot-hint forgot-hint-bad">Passwords do not match</p>
            )}

            <button type="submit" className="forgot-button" disabled={loading}>
              {loading ? "Updating Password..." : "Reset Password"}
            </button>

            <button
              type="button"
              className="forgot-secondary-button"
              onClick={handleResendOtp}
              disabled={resendLoading || resendTimer > 0}
            >
              <RefreshCw size={14} />
              <span>
                {resendLoading
                  ? "Sending..."
                  : resendTimer > 0
                  ? `Resend OTP in ${resendTimer}s`
                  : "Resend OTP"}
              </span>
            </button>

            <button
              type="button"
              className="forgot-text-button"
              onClick={() => {
                setStep(1);
                setOtp("");
                setNewPassword("");
                setConfirmPassword("");
                setShowPassword(false);
                setResendTimer(0);
                setError("");
                setSuccess("");
              }}
            >
              Change Email
            </button>
          </form>
        )}

        {step === 3 && (
          <div className="forgot-complete">
            <p>Your account credentials are updated. Sign in to access CRIMSON ARENA.</p>
            <Link to="/login" className="forgot-button forgot-login-button">
              Back to Sign In
            </Link>
          </div>
        )}

        {step !== 3 && (
          <div className="forgot-footer">
            <Link to="/login">
              <ArrowLeft size={14} />
              <span>Back to Sign In</span>
            </Link>
          </div>
        )}
      </motion.div>
    </div>
  );
};

export default ForgotPassword;