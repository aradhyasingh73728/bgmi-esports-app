import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCheck,
  Copy,
  Check,
  KeyRound,
  Wallet,
  Trophy,
  Info,
  BellRing,
  RefreshCw,
} from "lucide-react";
import { useToast } from "../context/ToastContext";
import { getProfileId } from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import {
  fetchMergedNotifications,
  markNotificationsAsRead,
} from "../utils/notificationsApi";
import "./Notifications.css";

const formatDateTime = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const classifyNotification = (item) => {
  if (item.room_id || /room|password|match/i.test(`${item.title} ${item.message}`)) {
    return "room";
  }
  if (/wallet|deposit|withdraw|prize|winning|refund/i.test(`${item.title} ${item.message}`)) {
    return "wallet";
  }
  return "general";
};

const Notifications = () => {
  const toast = useToast();
  const [profileId] = useState(() => getProfileId());
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [copiedId, setCopiedId] = useState("");
  const [permission, setPermission] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!profileId) {
        setLoading(false);
        return;
      }

      if (!silent) setRefreshing(true);
      try {
        const list = await fetchMergedNotifications(profileId, { limit: 80 });
        setItems(list);
      } catch {
        // ignore gracefully
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [profileId]
  );

  useEffect(() => {
    loadNotifications(false);

    if (!profileId) return undefined;

    const handleExternalSync = () => loadNotifications(true);
    window.addEventListener("crimson-notifications-sync", handleExternalSync);

    const unsubNotifs = subscribeTableChanges({
      channelPrefix: "notif-center",
      table: "notifications",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 10000,
      onEvent: () => loadNotifications(true),
      onSync: (status) => {
        if (status === "resumed" || status === "online" || status === "poll") {
          loadNotifications(true);
        }
      },
    });

    const unsubJoins = subscribeTableChanges({
      channelPrefix: "notif-joins",
      table: "tournament_joins",
      filter: `profile_id=eq.${profileId}`,
      pollIntervalMs: 0,
      onEvent: () => loadNotifications(true),
    });

    return () => {
      window.removeEventListener("crimson-notifications-sync", handleExternalSync);
      unsubNotifs();
      unsubJoins();
    };
  }, [profileId, loadNotifications]);

  const markOneRead = async (item) => {
    if (!item || item.is_read) return;
    setItems((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
    );
    await markNotificationsAsRead(profileId, [item]);
    window.dispatchEvent(new CustomEvent("crimson-notifications-sync"));
  };

  const markAllRead = async () => {
    const unreadItems = items.filter((i) => !i.is_read);
    if (!unreadItems.length) return;
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await markNotificationsAsRead(profileId, unreadItems);
    window.dispatchEvent(new CustomEvent("crimson-notifications-sync"));
    toast.success("All notifications marked as read.");
  };

  const handleCopy = async (id, label, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopiedId(`${id}-${label}`);
      toast.success(`${label} copied.`);
      window.setTimeout(() => setCopiedId(""), 1800);
    } catch {
      toast.error(`Unable to copy ${label}.`);
    }
  };

  const requestPush = async () => {
    if (typeof Notification === "undefined") {
      toast.info("Browser notifications are not supported on this device.");
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        toast.success("Desktop & mobile room alerts enabled.");
      } else {
        toast.warning("Notification permission was not granted.");
      }
    } catch {
      toast.error("Unable to request notification permission.");
    }
  };

  const unreadCount = useMemo(
    () => items.filter((item) => !item.is_read).length,
    [items]
  );

  const filteredItems = useMemo(() => {
    if (filter === "unread") return items.filter((i) => !i.is_read);
    if (filter === "room") return items.filter((i) => classifyNotification(i) === "room");
    if (filter === "wallet") return items.filter((i) => classifyNotification(i) === "wallet");
    return items;
  }, [items, filter]);

  return (
    <div className="ca-page-shell notif-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Bell size={14} /> REAL-TIME ALERTS
          </span>
          <h1 className="ca-page-title">Notifications</h1>
          <p className="ca-page-subtitle">
            Instant alerts for Room ID & Password drops, wallet updates, and match payouts.
          </p>
        </div>

        <div className="notif-header-actions">
          {permission !== "granted" && permission !== "unsupported" && (
            <button type="button" className="ca-btn-secondary" onClick={requestPush}>
              <BellRing size={15} />
              <span>Enable Browser Alerts</span>
            </button>
          )}
          <button
            type="button"
            className="ca-btn-secondary"
            disabled={unreadCount === 0}
            onClick={markAllRead}
          >
            <CheckCheck size={15} />
            <span>Mark All Read ({unreadCount})</span>
          </button>
          <button
            type="button"
            className="ca-btn-secondary"
            onClick={() => loadNotifications(false)}
            disabled={refreshing}
            aria-label="Refresh notifications"
          >
            <RefreshCw size={15} className={refreshing ? "ca-spin-icon" : ""} />
          </button>
        </div>
      </header>

      <div className="notif-filter-tabs">
        {[
          { key: "all", label: `All (${items.length})` },
          { key: "unread", label: `Unread (${unreadCount})` },
          { key: "room", label: "Room Alerts" },
          { key: "wallet", label: "Wallet & Prizes" },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`notif-tab-btn ${filter === tab.key ? "active" : ""}`}
            onClick={() => setFilter(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="notif-list">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="ca-skeleton notif-skeleton" />
          ))}
        </div>
      ) : filteredItems.length > 0 ? (
        <div className="notif-list">
          {filteredItems.map((item) => {
            const category = classifyNotification(item);
            const Icon =
              category === "room"
                ? KeyRound
                : category === "wallet"
                ? Wallet
                : item.title?.toLowerCase().includes("win")
                ? Trophy
                : Info;

            return (
              <article
                key={item.id}
                className={`notif-card ${!item.is_read ? "is-unread" : ""}`}
                onClick={() => markOneRead(item)}
              >
                <div className={`notif-icon-wrap type-${category}`}>
                  <Icon size={18} />
                </div>

                <div className="notif-body">
                  <div className="notif-top-line">
                    <h3>{item.title || "Platform Notification"}</h3>
                    <span className="notif-time ca-mono">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  <p className="notif-msg">{item.message}</p>

                  {(item.room_id || item.room_password) && (
                    <div
                      className="notif-room-creds"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {item.room_id && (
                        <div className="notif-cred-chip">
                          <span>Room ID:</span>
                          <strong className="ca-mono">{item.room_id}</strong>
                          <button
                            type="button"
                            onClick={() => handleCopy(item.id, "Room ID", item.room_id)}
                            aria-label="Copy Room ID"
                          >
                            {copiedId === `${item.id}-Room ID` ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      )}
                      {item.room_password && (
                        <div className="notif-cred-chip">
                          <span>Pass:</span>
                          <strong className="ca-mono">{item.room_password}</strong>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(item.id, "Room Password", item.room_password)
                            }
                            aria-label="Copy Room Password"
                          >
                            {copiedId === `${item.id}-Room Password` ? (
                              <Check size={13} />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {!item.is_read && <span className="notif-unread-dot" aria-label="Unread" />}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Bell size={24} />
          </div>
          <h3>No Notifications Here</h3>
          <p>
            Room credentials, tournament announcements, and payout updates appear here in real time.
          </p>
        </div>
      )}
    </div>
  );
};

export default Notifications;
