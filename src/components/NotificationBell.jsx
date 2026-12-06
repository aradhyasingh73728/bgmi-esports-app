import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import {
  Bell,
  X,
  CheckCheck,
  Trophy,
  Wallet,
  Radio,
  ShieldAlert,
  ArrowRight,
  Copy,
} from "lucide-react";
import { getProfileId } from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import {
  fetchMergedNotifications,
  markNotificationsAsRead,
} from "../utils/notificationsApi";
import { useToast } from "../context/ToastContext";
import "./NotificationBell.css";

const inferCategoryIcon = (item) => {
  const text = `${item?.title || ""} ${item?.message || ""}`.toLowerCase();
  if (item?.room_id || text.includes("room")) return <Radio size={15} />;
  if (
    text.includes("deposit") ||
    text.includes("withdraw") ||
    text.includes("wallet")
  ) {
    return <Wallet size={15} />;
  }
  if (text.includes("prize") || text.includes("win") || text.includes("result")) {
    return <Trophy size={15} />;
  }
  return <ShieldAlert size={15} />;
};

const NotificationBell = () => {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activeToast, setActiveToast] = useState(null);

  const containerRef = useRef(null);
  const touchStartX = useRef(0);
  const touchEndX = useRef(0);
  const hasLoadedOnceRef = useRef(false);
  const knownIdsRef = useRef(new Set());

  const toastTimerRef = useRef(null);

  const profileId = getProfileId();

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const triggerLiveToast = useCallback((notif) => {
    if (!notif) return;
    setActiveToast(notif);

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      window.Notification.permission === "granted" &&
      document.visibilityState === "hidden"
    ) {
      try {
        new window.Notification(notif.title || "CRIMSON ARENA Update", {
          body: notif.room_id
            ? "New match update available inside CRIMSON ARENA."
            : String(notif.message || "").slice(0, 110),
          icon: "/pwa-icon.svg",
        });
      } catch {
        // Ignore browser notification errors
      }
    }

    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setActiveToast((current) => (current?.id === notif.id ? null : current));
    }, 7000);
  }, []);

  const fetchNotifications = useCallback(
    async (silent = false) => {
      if (!profileId) return;

      if (!silent) setLoading(true);
      try {
        const list = await fetchMergedNotifications(profileId, { limit: 40 });

        if (hasLoadedOnceRef.current) {
          const newlyArrived = list.find(
            (n) => !n.is_read && !knownIdsRef.current.has(String(n.id))
          );
          if (newlyArrived) {
            triggerLiveToast(newlyArrived);
          }
        }

        list.forEach((n) => knownIdsRef.current.add(String(n.id)));
        hasLoadedOnceRef.current = true;

        setNotifications(list);
        setUnreadCount(list.filter((n) => !n.is_read).length);
      } catch {
        // Non-fatal fallback
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [profileId, triggerLiveToast]
  );

  useEffect(() => {
    if (!profileId) return undefined;

    hasLoadedOnceRef.current = false;
    knownIdsRef.current = new Set();
    fetchNotifications(false);

    const handleExternalSync = () => {
      fetchNotifications(true);
    };
    window.addEventListener("crimson-notifications-sync", handleExternalSync);

    const unsubscribeNotifs = subscribeTableChanges({
      channelPrefix: "bell-notifications",
      table: "notifications",
      event: "INSERT",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 10000,
      onEvent: (payload) => {
        const newNotif = payload?.new;
        if (newNotif?.id) {
          knownIdsRef.current.add(String(newNotif.id));
          triggerLiveToast(newNotif);
        }
        fetchNotifications(true);
      },
      onSync: (state) => {
        if (state === "resumed" || state === "online" || state === "poll") {
          fetchNotifications(true);
        }
      },
    });

    const unsubscribeJoins = subscribeTableChanges({
      channelPrefix: "bell-joins",
      table: "tournament_joins",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 0,
      onEvent: () => fetchNotifications(true),
    });

    return () => {
      window.removeEventListener("crimson-notifications-sync", handleExternalSync);
      unsubscribeNotifs();
      unsubscribeJoins();
    };
  }, [profileId, fetchNotifications, triggerLiveToast]);

  useEffect(() => {
    const onOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const onEsc = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEsc);
    };
  }, []);

  const handleTouchStart = (e) => {
    touchStartX.current = e.targetTouches[0].clientX;
  };

  const handleTouchMove = (e) => {
    touchEndX.current = e.targetTouches[0].clientX;
  };

  const handleTouchEnd = () => {
    if (
      Math.abs(touchStartX.current - touchEndX.current) > 40 &&
      touchEndX.current !== 0
    ) {
      setActiveToast(null);
    }
    touchStartX.current = 0;
    touchEndX.current = 0;
  };

  const markAllAsRead = async () => {
    if (!profileId || unreadCount === 0) return;

    const unreadItems = notifications.filter((n) => !n.is_read);
    if (unreadItems.length === 0) return;

    setNotifications((previous) =>
      previous.map((n) => ({ ...n, is_read: true }))
    );
    setUnreadCount(0);

    try {
      await markNotificationsAsRead(profileId, unreadItems);
      window.dispatchEvent(new CustomEvent("crimson-notifications-sync"));
    } catch {
      // Ignore read sync failures
    }
  };

  const handleToggle = async () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      await fetchNotifications(true);
    }
  };

  const handleCopy = async (value, label) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(String(value));
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.info(`${label}: ${value}`);
    }
  };

  const formatDate = (date) => {
    if (!date) return "";
    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!profileId) return null;

  return (
    <>
      {activeToast && (
        <div
          className="notification-live-toast"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          role="status"
        >
          <div className="notification-toast-header">
            <span className="notification-toast-title">
              <Bell size={16} />
              <span>{activeToast.title || "ARENA ALERT"}</span>
            </span>
            <button
              type="button"
              className="notification-toast-close"
              onClick={() => setActiveToast(null)}
              aria-label="Dismiss alert"
            >
              <X size={15} />
            </button>
          </div>

          <p className="notification-toast-message">{activeToast.message}</p>

          {activeToast.room_id && (
            <div className="notification-toast-room">
              <div className="notification-toast-room-row">
                <span>Room ID</span>
                <strong className="ca-mono">{activeToast.room_id}</strong>
              </div>
              <div className="notification-toast-room-row">
                <span>Password</span>
                <strong className="ca-mono">
                  {activeToast.room_password || "Pending"}
                </strong>
              </div>
            </div>
          )}

          <div className="notification-toast-hint">Swipe horizontally to dismiss</div>
        </div>
      )}

      <div className="notification-container" ref={containerRef}>
        <button
          type="button"
          className="notification-bell-button"
          onClick={handleToggle}
          aria-label="Open notifications"
          aria-expanded={isOpen}
        >
          <Bell size={18} className="notification-bell-icon" />
          {unreadCount > 0 && (
            <span className="notification-unread-badge">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>

        {isOpen && (
          <div className="notification-dropdown" role="dialog" aria-label="Notifications">
            <div className="notification-header">
              <div>
                <h3>Notifications</h3>
                <span>{Math.min(notifications.length, 12)} recent updates</span>
              </div>
              <div className="notification-header-actions">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="notification-mark-btn"
                    onClick={markAllAsRead}
                    title="Mark all as read"
                  >
                    <CheckCheck size={15} />
                  </button>
                )}
                <button
                  type="button"
                  className="notification-close"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close notifications"
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            <div className="notification-list">
              {loading ? (
                <div className="notification-empty">Loading notifications...</div>
              ) : notifications.length === 0 ? (
                <div className="notification-empty">
                  <Bell size={28} className="notification-empty-icon" />
                  <strong>No notifications yet</strong>
                  <p>Match credentials, deposits, and results appear here live.</p>
                </div>
              ) : (
                notifications.slice(0, 12).map((n) => (
                  <div
                    key={n.id}
                    className={`notification-card ${
                      !n.is_read ? "notification-unread" : ""
                    }`}
                  >
                    <div className="notification-card-top">
                      <span className="notification-type-tag">
                        {inferCategoryIcon(n)}
                        <span>{n.room_id ? "Room Alert" : "Update"}</span>
                      </span>
                      <span className="notification-date">
                        {formatDate(n.created_at)}
                      </span>
                    </div>

                    <h4>{n.title}</h4>
                    <p className="notification-message">{n.message}</p>

                    {n.room_id && (
                      <div className="notification-room-details">
                        <div className="notification-room-row">
                          <span>Room ID</span>
                          <div className="notification-room-val">
                            <strong className="ca-mono">{n.room_id}</strong>
                            <button
                              type="button"
                              className="notification-copy-btn"
                              onClick={() => handleCopy(n.room_id, "Room ID")}
                              aria-label="Copy Room ID"
                            >
                              <Copy size={13} />
                            </button>
                          </div>
                        </div>
                        <div className="notification-room-row">
                          <span>Password</span>
                          <div className="notification-room-val">
                            <strong className="ca-mono">
                              {n.room_password || "Not available"}
                            </strong>
                            {n.room_password && (
                              <button
                                type="button"
                                className="notification-copy-btn"
                                onClick={() =>
                                  handleCopy(n.room_password, "Room Password")
                                }
                                aria-label="Copy Room Password"
                              >
                                <Copy size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="notification-footer">
              <span>REALTIME SYNC</span>
              <Link
                to="/notifications"
                className="notification-view-all"
                onClick={() => setIsOpen(false)}
              >
                <span>View All</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default NotificationBell;