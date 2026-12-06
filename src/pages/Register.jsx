import React, { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ShieldCheck,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  KeyRound,
  ArrowRight,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Trophy,
  Radio,
} from "lucide-react";
import { setStoredSession } from "../utils/security";
import heroArenaImg from "../assets/images/hero_crimson_arena_1796537118576.jpg";
import "./Auth.css";
import "./Register.css";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "[::1]";

const API_URL = isLocalhost
  ? "http://localhost:5001"
  : process.env.REACT_APP_API_URL ||
    "https://user-register-server-5001.onrender.com";

const GOOGLE_CLIENT_ID = process.env.REACT_APP_GOOGLE_CLIENT_ID;

const getInstallationId = () => {
  try {
    let installationId = localStorage.getItem("bgmi_installation_id");
    if (!installationId) {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        installationId = window.crypto.randomUUID();
      } else {
        installationId =
          "bgmi-" +
          Date.now().toString(36) +
          "-" +
          Math.random().toString(36).substring(2);
      }
      localStorage.setItem("bgmi_installation_id", installationId);
    }
    return installationId;
  } catch {
    throw new Error("Device identification failed. Please enable browser storage.");
  }
};

const getDeviceDetails = () => {
  const userAgent = navigator.userAgent || "";
  const platform = navigator.platform || "Unknown";
  let deviceName = "Unknown Device";
  let operatingSystem = "Unknown OS";
  let osVersion = "Unknown";
  let browserName = "Unknown Browser";
  let browserVersion = "Unknown";
  let deviceType = "Desktop";

  if (/Windows NT 10\.0/i.test(userAgent)) {
    operatingSystem = "Windows";
    osVersion = "10 or 11";
    deviceName = "Windows PC";
  } else if (/Android/i.test(userAgent)) {
    operatingSystem = "Android";
    const androidMatch = userAgent.match(/Android\s([\d.]+)/i);
    osVersion = androidMatch ? androidMatch[1] : "Unknown";
    deviceName = "Android Device";
  } else if (/iPhone|iPad|iPod/i.test(userAgent)) {
    operatingSystem = "iOS";
    const iosMatch = userAgent.match(/OS\s([\d_]+)/i);
    osVersion = iosMatch ? iosMatch[1].replace(/_/g, ".") : "Unknown";
    deviceName = /iPad/i.test(userAgent) ? "Apple iPad" : "Apple iPhone";
  } else if (/Mac OS X/i.test(userAgent)) {
    operatingSystem = "macOS";
    const macMatch = userAgent.match(/Mac OS X\s([\d_]+)/i);
    osVersion = macMatch ? macMatch[1].replace(/_/g, ".") : "Unknown";
    deviceName = "Mac";
  } else if (/Linux/i.test(userAgent)) {
    operatingSystem = "Linux";
    deviceName = "Linux Device";
  }

  if (/iPad|Tablet/i.test(userAgent)) {
    deviceType = "Tablet";
  } else if (/Mobile|Android|iPhone|iPod/i.test(userAgent)) {
    deviceType = "Mobile";
  }

  let browserMatch = null;
  if (/Edg\//i.test(userAgent)) {
    browserName = "Microsoft Edge";
    browserMatch = userAgent.match(/Edg\/([\d.]+)/i);
  } else if (/OPR\//i.test(userAgent)) {
    browserName = "Opera";
    browserMatch = userAgent.match(/OPR\/([\d.]+)/i);
  } else if (/Firefox\//i.test(userAgent)) {
    browserName = "Firefox";
    browserMatch = userAgent.match(/Firefox\/([\d.]+)/i);
  } else if (/Chrome\//i.test(userAgent)) {
    browserName = "Google Chrome";
    browserMatch = userAgent.match(/Chrome\/([\d.]+)/i);
  } else if (/Safari\//i.test(userAgent)) {
    browserName = "Safari";
    browserMatch = userAgent.match(/Version\/([\d.]+)/i);
  }
  browserVersion = browserMatch ? browserMatch[1] : "Unknown";

  let timezone = "Unknown";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown";
  } catch {
    timezone = "Unknown";
  }

  return {
    installationId: getInstallationId(),
    deviceName,
    operatingSystem,
    osVersion,
    browserName,
    browserVersion,
    deviceType,
    screenWidth: window.screen?.width || null,
    screenHeight: window.screen?.height || null,
    language: navigator.language || "Unknown",
    timezone,
    platform,
  };
};

const Register = () => {
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const googleButtonRef = useRef(null);

  const saveUserSession = useCallback(
    (freshUser) => {
      const userData = {
        id: freshUser.id,
        username: freshUser.username,
        email: freshUser.email,
        profile_id: freshUser.profile_id,
        verified: Boolean(freshUser.verified),
        balance: freshUser.balance || 0,
        backend_token: freshUser.token || "",
      };

      setStoredSession(userData);
      try {
        sessionStorage.removeItem("auto_login_email");
        sessionStorage.removeItem("auto_login_password");
      } catch {
        // Ignore storage errors
      }
      navigate("/profile", { replace: true });
    },
    [navigate]
  );

  const handleGoogleCredential = useCallback(
    async (response) => {
      setError("");
      setSuccess("");
      setGoogleLoading(true);

      try {
        if (!response?.credential) {
          throw new Error("Google credential not received.");
        }

        const deviceDetails = getDeviceDetails();
        const res = await fetch(`${API_URL}/api/google-login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            credential: response.credential,
            mode: "register",
            ...deviceDetails,
          }),
        });

        const data = await res.json();

        if (!res.ok || !data.success) {
          if (data.code === "ACCOUNT_EXISTS") {
            setError("Already registered with this Gmail. Please sign in.");
            return;
          }
          throw new Error(data.error || "Google registration failed.");
        }

        saveUserSession(data.user);
      } catch (err) {
        setError(err.message || "Google registration failed.");
      } finally {
        setGoogleLoading(false);
      }
    },
    [saveUserSession]
  );

  const handleCustomGoogleSignUp = useCallback(() => {
    if (!window.google?.accounts?.id) {
      setError("Google Sign-Up is not configured or not ready.");
      return;
    }

    setGoogleLoading(true);
    setError("");
    setSuccess("");

    try {
      window.google.accounts.id.prompt((notification) => {
        if (notification?.isDisplayed?.()) return;

        if (notification?.isDismissedMoment?.()) {
          if (notification.getDismissedReason?.() === "credential_returned") {
            return;
          }
          setGoogleLoading(false);
          return;
        }

        if (
          notification?.isNotDisplayed?.() ||
          notification?.isSkippedMoment?.()
        ) {
          setGoogleLoading(false);
          setError("Google popup could not open. Please try again.");
        }
      });
    } catch {
      setGoogleLoading(false);
      setError("Google popup could not open in this window.");
    }
  }, []);

  useEffect(() => {
    if (otpSent || !GOOGLE_CLIENT_ID) return undefined;

    let script = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );

    const initializeGoogle = () => {
      try {
        if (!window.google?.accounts?.id || !googleButtonRef.current) return;
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleCredential,
          auto_select: false,
        });
      } catch {
        setError("Google Sign-Up could not initialize in this window.");
      }
    };

    const handleScriptError = () => {
      setError("Could not load Google Sign-Up. Please try again.");
    };

    if (script) {
      if (window.google?.accounts?.id) {
        initializeGoogle();
      } else {
        script.addEventListener("load", initializeGoogle);
        script.addEventListener("error", handleScriptError);
      }
    } else {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.onload = initializeGoogle;
      script.onerror = handleScriptError;
      document.head.appendChild(script);
    }

    return () => {
      script?.removeEventListener("load", initializeGoogle);
      script?.removeEventListener("error", handleScriptError);
    };
  }, [otpSent, handleGoogleCredential]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    if (!username.trim() || !email.trim() || !password || !confirmPassword) {
      setError("Please fill in all required fields.");
      setLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      setLoading(false);
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      setLoading(false);
      return;
    }

    try {
      const cleanEmail = email.toLowerCase().trim();
      const deviceDetails = getDeviceDetails();

      const res = await fetch(`${API_URL}/api/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          email: cleanEmail,
          password: password.trim(),
          ...deviceDetails,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || "Registration failed.");
      }

      setOtpSent(true);
      setSuccess("Verification OTP sent to your email address.");
    } catch (err) {
      setError(err.message || "Registration failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setOtpLoading(true);

    if (!otp || otp.length !== 6) {
      setError("Please enter the 6-digit OTP.");
      setOtpLoading(false);
      return;
    }

    try {
      const deviceDetails = getDeviceDetails();
      const res = await fetch(`${API_URL}/api/verify-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          otp: otp.trim(),
          ...deviceDetails,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || "OTP verification failed.");
      }

      const freshUser = data.user;
      const userData = {
        id: freshUser.id,
        username: freshUser.username,
        email: freshUser.email,
        profile_id: freshUser.profile_id,
        verified: true,
        balance: freshUser.balance || 0,
        backend_token: freshUser.token || "",
      };

      setStoredSession(userData);
      setSuccess("Email verified. Redirecting to your profile...");

      window.setTimeout(() => {
        navigate("/profile", { replace: true });
      }, 650);
    } catch (err) {
      setError(err.message || "OTP verification failed.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError("");
    setSuccess("");
    setResendLoading(true);

    try {
      const deviceDetails = getDeviceDetails();
      const res = await fetch(`${API_URL}/api/resend-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.toLowerCase().trim(),
          ...deviceDetails,
        }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || data.message || "Could not resend OTP.");
      }

      setOtp("");
      setSuccess("A fresh OTP has been sent to your email.");
    } catch (err) {
      setError(err.message || "Could not resend OTP.");
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="auth-split-wrapper">
      <motion.div
        className="auth-split-card"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
      >
        <div
          className="auth-hero-panel"
          style={{ backgroundImage: `url("${heroArenaImg}")` }}
        >
          <div className="auth-hero-overlay" />
          <div className="auth-hero-content">
            <div className="auth-brand-badge">
              <ShieldCheck size={22} />
              <span>CRIMSON ARENA</span>
            </div>

            <h1 className="auth-hero-title">
              Claim Your <span>Arena</span> Roster Spot.
            </h1>

            <p className="auth-hero-copy">
              Create your verified player profile to join daily Classic and TDM
              scrims, track kills, and climb seasonal rankings.
            </p>
          </div>

          <div className="auth-hero-points">
            <div className="auth-hero-point">
              <Trophy size={16} />
              <span>Verified OTP protection on every new account</span>
            </div>
            <div className="auth-hero-point">
              <Radio size={16} />
              <span>Real-time lobby slots and match countdowns</span>
            </div>
          </div>
        </div>

        <div className="auth-form-panel">
          {!otpSent ? (
            <>
              <div className="register-header">
                <div className="register-mobile-brand">
                  <ShieldCheck size={18} />
                  <span>CRIMSON ARENA</span>
                </div>
                <h2 className="register-title">Create Account</h2>
                <p className="register-subtitle">Register your competitive profile</p>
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

              <form onSubmit={handleRegister}>
                <div className="input-group">
                  <div className="auth-field-wrap">
                    <User size={16} className="auth-field-icon" />
                    <input
                      className="auth-input"
                      type="text"
                      placeholder="Player Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </div>
                </div>

                <div className="input-group">
                  <div className="auth-field-wrap">
                    <Mail size={16} className="auth-field-icon" />
                    <input
                      className="auth-input"
                      type="email"
                      placeholder="Email Address"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      required
                    />
                  </div>
                </div>

                <div className="input-group">
                  <div className="auth-field-wrap">
                    <Lock size={16} className="auth-field-icon" />
                    <input
                      className="auth-input auth-input-pw"
                      type={showPassword ? "text" : "password"}
                      placeholder="Password (min 6 characters)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="input-group">
                  <div className="auth-field-wrap">
                    <Lock size={16} className="auth-field-icon" />
                    <input
                      className="auth-input"
                      type={showPassword ? "text" : "password"}
                      placeholder="Confirm Password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      autoComplete="new-password"
                      required
                    />
                  </div>
                </div>

                <button
                  className="register-button"
                  type="submit"
                  disabled={loading || googleLoading}
                >
                  <span>{loading ? "Sending OTP..." : "Create Account"}</span>
                  {!loading && <ArrowRight size={16} />}
                </button>
              </form>

              <div className="google-register-section">
                <div className="google-register-divider">OR</div>

                <button
                  type="button"
                  ref={googleButtonRef}
                  className="google-register-button"
                  aria-label="Sign up with Google"
                  disabled={googleLoading}
                  onClick={handleCustomGoogleSignUp}
                >
                  <svg className="google-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.16v2.85A11 11 0 0 0 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.36-2.11V7.04H2.16A11 11 0 0 0 1 12c0 1.78.43 3.46 1.16 4.96l3.68-2.87z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.08.56 4.23 1.66l3.17-3.17C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.16 7.04l3.68 2.87C6.71 7.3 9.14 5.38 12 5.38z"
                      fill="#EA4335"
                    />
                  </svg>
                  <span>
                    {googleLoading ? "Connecting..." : "Sign up with Google"}
                  </span>
                </button>
              </div>

              <div className="login-link">
                Already registered?{" "}
                <Link to="/login" className="login-btn">
                  Sign In
                </Link>
                <div className="auth-rules-hint">
                  By registering, you agree to <Link to="/rules">Fair Play Rules</Link>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="register-header">
                <h2 className="register-title">Verify Email</h2>
                <p className="register-subtitle">
                  Enter the 6-digit verification code sent to{" "}
                  <strong>{email.toLowerCase().trim()}</strong>
                </p>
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

              <form onSubmit={handleVerifyOtp}>
                <div className="input-group">
                  <div className="auth-field-wrap">
                    <KeyRound size={16} className="auth-field-icon" />
                    <input
                      className="auth-input register-otp-input ca-mono"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="6-Digit OTP"
                      value={otp}
                      onChange={(e) =>
                        setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                      }
                      autoComplete="one-time-code"
                      required
                    />
                  </div>
                </div>

                <button
                  className="register-button"
                  type="submit"
                  disabled={otpLoading}
                >
                  <span>{otpLoading ? "Verifying..." : "Verify Email"}</span>
                </button>
              </form>

              <div className="register-otp-actions">
                <button
                  type="button"
                  className="register-secondary-btn"
                  onClick={handleResendOtp}
                  disabled={resendLoading}
                >
                  <RefreshCw size={14} />
                  <span>{resendLoading ? "Sending..." : "Resend OTP"}</span>
                </button>

                <button
                  type="button"
                  className="register-text-btn"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setError("");
                    setSuccess("");
                  }}
                >
                  Change Email Address
                </button>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
