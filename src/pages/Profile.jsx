import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  User,
  Camera,
  Landmark,
  Wallet,
  Crosshair,
  Trophy,
  Scale,
  Headphones,
  Download,
  BellRing,
  CheckCircle2,
  X,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { usePWAInstall } from "../hooks/usePWAInstall";
import LogoutButton from "../components/LogoutButton";
import {
  getStoredSession,
  setStoredSession,
  getAuthToken,
  clearStoredSession,
  validateUploadFile,
} from "../utils/security";
import "./Profile.css";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "[::1]";

const API_URL = (
  isLocalhost
    ? "http://localhost:5001"
    : process.env.REACT_APP_API_URL ||
      "https://user-register-server-5001.onrender.com"
).replace(/\/+$/, "");

const MAX_FILE_SIZE = 2 * 1024 * 1024;

const gamingAvatars = Array.from(
  { length: 12 },
  (_, i) => `/avatars/avatar${i + 1}.svg`
);

const getFallbackAvatar = (name) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(
    name || "User"
  )}&background=8b101b&color=fff&size=512`;

const Profile = () => {
  const navigate = useNavigate();
  const toast = useToast();
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  const [profile, setProfile] = useState(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isAvatarUpdating, setIsAvatarUpdating] = useState(false);

  const [isEditingAvatar, setIsEditingAvatar] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  const [notifPerm, setNotifPerm] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      try {
        const parsedUser = getStoredSession();
        const token = getAuthToken();

        if (!parsedUser || !token) {
          clearStoredSession();
          navigate("/login", { replace: true });
          return;
        }

        if (isMounted) {
          setProfile({
            id: parsedUser.profile_id || "BGMI-Pending",
            name: parsedUser.username || "Player",
            avatar: parsedUser.avatar || getFallbackAvatar(parsedUser.username),
            email: parsedUser.email,
          });
        }

        const serverRes = await fetch(`${API_URL}/api/my-profile`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (serverRes.status === 401 || serverRes.status === 403) {
          clearStoredSession();
          navigate("/login", { replace: true });
          return;
        }

        if (!serverRes.ok) return;

        const serverData = await serverRes.json();
        if (serverData.success && serverData.user && isMounted) {
          const freshUser = serverData.user;
          setStoredSession({
            ...freshUser,
            backend_token: token,
          });

          setProfile({
            id: freshUser.profile_id || parsedUser.profile_id,
            name: freshUser.username || parsedUser.username || "Player",
            avatar: freshUser.avatar || getFallbackAvatar(freshUser.username),
            email: freshUser.email || parsedUser.email,
          });
        }
      } catch {
        // silent fallback to local session
      } finally {
        if (isMounted) setIsInitialLoading(false);
      }
    };

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [navigate]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const resetAvatarModal = () => {
    if (isAvatarUpdating) return;
    setSelectedFile(null);
    setPreviewUrl(null);
    setIsEditingAvatar(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateUploadFile(file, { maxBytes: MAX_FILE_SIZE });
    if (!validation.valid) {
      toast.error(validation.message);
      e.target.value = "";
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUpdateAvatar = async (avatarSource) => {
    if (!avatarSource || isAvatarUpdating) return;
    setIsAvatarUpdating(true);

    try {
      const storedUser = getStoredSession();
      const token = getAuthToken();

      if (!storedUser || !token) {
        toast.warning("Your session has expired. Please sign in again.");
        clearStoredSession();
        navigate("/login", { replace: true });
        return;
      }

      let bodyData;
      const headers = { Authorization: `Bearer ${token}` };

      if (typeof avatarSource === "string") {
        bodyData = JSON.stringify({ avatarUrl: avatarSource });
        headers["Content-Type"] = "application/json";
      } else {
        const formData = new FormData();
        formData.append("avatar", avatarSource);
        bodyData = formData;
      }

      const res = await fetch(`${API_URL}/api/update-profile-pic`, {
        method: "POST",
        headers,
        body: bodyData,
      });

      if (res.status === 401 || res.status === 403) {
        clearStoredSession();
        toast.error("Your session has expired. Please sign in again.");
        navigate("/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (data.success) {
        const updatedAvatar = data.avatar;
        setProfile((prev) =>
          prev ? { ...prev, avatar: updatedAvatar } : prev
        );
        setStoredSession({
          ...storedUser,
          avatar: updatedAvatar,
        });

        setSelectedFile(null);
        setPreviewUrl(null);
        setIsEditingAvatar(false);
        toast.success("Profile avatar updated.");
      } else {
        toast.error(data.message || "Unable to update profile picture.");
      }
    } catch {
      toast.error("Server error. Please try again later.");
    } finally {
      setIsAvatarUpdating(false);
    }
  };

  const handleEnablePush = async () => {
    if (typeof Notification === "undefined") {
      toast.info("Browser notifications are unavailable on this device.");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
      if (result === "granted") {
        toast.success("Real-time room alerts enabled.");
      } else {
        toast.warning("Notification permission was dismissed or blocked.");
      }
    } catch {
      toast.error("Unable to enable browser alerts.");
    }
  };

  if (!profile && isInitialLoading) {
    return (
      <div className="ca-page-shell esports-profile">
        <div className="ca-skeleton profile-skeleton-hero" />
        <div className="profile-quick-grid">
          {[1, 2, 3, 4].map((item) => (
            <div key={item} className="ca-skeleton profile-skeleton-tile" />
          ))}
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="ca-page-shell esports-profile">
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <User size={24} />
          </div>
          <h3>Session Unavailable</h3>
          <p>Sign in again to load your Crimson Arena player profile.</p>
          <Link to="/login" className="ca-btn-primary">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="ca-page-shell esports-profile">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <User size={14} /> COMPETITOR IDENTITY
          </span>
          <h1 className="ca-page-title">Player Profile</h1>
          <p className="ca-page-subtitle">
            Manage your gaming avatar, bank verification, app installation, and alerts.
          </p>
        </div>

        <LogoutButton />
      </header>

      {/* Player Card */}
      <section className="profile-hero-card">
        <button
          type="button"
          className={`avatar-container ${isAvatarUpdating ? "avatar-updating" : ""}`}
          onClick={() => {
            if (!isAvatarUpdating) setIsEditingAvatar(true);
          }}
          aria-label="Change profile avatar"
        >
          <div className="avatar-circle">
            <img
              src={profile.avatar}
              alt={`${profile.name} avatar`}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = getFallbackAvatar(profile.name);
              }}
            />
          </div>
          <span className="edit-overlay">
            <Camera size={13} />
            <span>Edit</span>
          </span>
        </button>

        <div className="player-details">
          <h2 className="gamer-name">{profile.name}</h2>
          <p className="player-email">{profile.email || "Verified Player"}</p>
          <div className="id-row ca-mono">
            <span>PLAYER ID:</span>
            <strong>{profile.id?.replace(/^FF-/, "BGMI-")}</strong>
          </div>
        </div>

        <div className="profile-hero-actions">
          <button
            type="button"
            className="ca-btn-primary"
            onClick={() => navigate("/bank-details")}
          >
            <Landmark size={16} />
            <span>Bank Details</span>
          </button>

          {canInstall && (
            <button
              type="button"
              className="ca-btn-secondary"
              onClick={promptInstall}
            >
              <Download size={16} />
              <span>Install App</span>
            </button>
          )}

          {isInstalled && (
            <span className="pwa-installed-badge">
              <CheckCircle2 size={15} />
              <span>App Installed</span>
            </span>
          )}
        </div>
      </section>

      {/* Quick Navigation Shortcuts */}
      <section className="profile-quick-grid">
        <Link to="/wallet" className="profile-quick-tile">
          <Wallet size={20} />
          <div>
            <strong>Wallet & Funds</strong>
            <span>Deposit, withdraw & ledger</span>
          </div>
        </Link>

        <Link to="/my-matches" className="profile-quick-tile">
          <Crosshair size={20} />
          <div>
            <strong>My Matches</strong>
            <span>Joined slots & Room IDs</span>
          </div>
        </Link>

        <Link to="/winning-history" className="profile-quick-tile">
          <Trophy size={20} />
          <div>
            <strong>Winning History</strong>
            <span>Prize payouts & eliminations</span>
          </div>
        </Link>

        <Link to="/rules" className="profile-quick-tile">
          <Scale size={20} />
          <div>
            <strong>Rules & Fair Play</strong>
            <span>15-point player charter</span>
          </div>
        </Link>

        <Link to="/help" className="profile-quick-tile">
          <Headphones size={20} />
          <div>
            <strong>Help & Support</strong>
            <span>Private dispute & deposit chat</span>
          </div>
        </Link>

        {notifPerm !== "unsupported" && (
          <button
            type="button"
            className="profile-quick-tile"
            onClick={handleEnablePush}
          >
            <BellRing size={20} />
            <div>
              <strong>Room Alerts</strong>
              <span>
                {notifPerm === "granted"
                  ? "Enabled on this browser"
                  : "Tap to allow desktop/mobile alerts"}
              </span>
            </div>
          </button>
        )}
      </section>

      {/* Avatar Modal */}
      {isEditingAvatar && (
        <div className="avatar-modal" onClick={resetAvatarModal}>
          <div
            className="modal-content"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Choose profile picture"
          >
            <div className="modal-header-row">
              <h3>Choose Profile Avatar</h3>
              <button
                type="button"
                className="modal-close-x"
                onClick={resetAvatarModal}
                disabled={isAvatarUpdating}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            <p className="modal-sub">Select a preset tactical avatar:</p>

            <div className="default-avatars-grid">
              {gamingAvatars.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => handleUpdateAvatar(url)}
                  disabled={isAvatarUpdating}
                  className={`selectable-avatar-btn ${
                    profile.avatar === url ? "active" : ""
                  }`}
                >
                  <img src={url} alt={`Gaming Avatar ${index + 1}`} />
                </button>
              ))}
            </div>

            <div className="custom-upload-section">
              <p className="modal-sub">Or upload a custom image (max 2MB):</p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleFileChange}
                disabled={isAvatarUpdating}
              />

              {previewUrl && (
                <div className="upload-preview">
                  <img src={previewUrl} alt="Selected Avatar Preview" />
                  <button
                    type="button"
                    className="ca-btn-primary"
                    onClick={() => handleUpdateAvatar(selectedFile)}
                    disabled={isAvatarUpdating || !selectedFile}
                  >
                    {isAvatarUpdating ? "Saving..." : "Upload & Save"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Profile;