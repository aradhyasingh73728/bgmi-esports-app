// src/utils/realtimeSync.js
import { supabase, isSupabaseConfigured } from "../supabaseClient";

let channelCounter = 0;

/**
 * Subscribe to a Supabase Postgres table with automatic visibility-recovery,
 * online reconnect, deduplicated cleanup, and automatic REST-poll fallback
 * whenever Supabase Realtime is unavailable or disconnected.
 */
export const subscribeTableChanges = ({
  channelPrefix = "crimson-sync",
  table,
  event = "*",
  filter,
  onEvent,
  onSync,
  pollIntervalMs = 12000,
}) => {
  if (!table || typeof onEvent !== "function") {
    return () => {};
  }

  channelCounter += 1;
  const channelName = `${channelPrefix}-${table}-${channelCounter}`;
  let active = true;
  let pollTimer = null;

  const stopPolling = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPolling = () => {
    if (pollTimer || typeof onSync !== "function" || pollIntervalMs <= 0) {
      return;
    }
    pollTimer = setInterval(() => {
      if (!active) return;
      if (document.visibilityState === "visible") {
        onSync("poll");
      }
    }, pollIntervalMs);
  };

  let channel = null;

  if (isSupabaseConfigured) {
    const subscriptionConfig = {
      event,
      schema: "public",
      table,
      ...(filter ? { filter } : {}),
    };

    channel = supabase
      .channel(channelName)
      .on("postgres_changes", subscriptionConfig, (payload) => {
        if (!active) return;
        onEvent(payload);
      })
      .subscribe((status) => {
        if (!active) return;
        if (status === "SUBSCRIBED") {
          stopPolling();
          if (typeof onSync === "function") {
            onSync("connected");
          }
        } else if (
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED"
        ) {
          startPolling();
          if (typeof onSync === "function") {
            onSync("reconnecting");
          }
        }
      });
  } else {
    startPolling();
  }

  const handleVisibility = () => {
    if (document.visibilityState === "visible" && typeof onSync === "function") {
      onSync("resumed");
    }
  };

  const handleOnline = () => {
    if (typeof onSync === "function") {
      onSync("online");
    }
  };

  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("online", handleOnline);

  return () => {
    active = false;
    stopPolling();
    document.removeEventListener("visibilitychange", handleVisibility);
    window.removeEventListener("online", handleOnline);
    if (channel) {
      try {
        supabase.removeChannel(channel);
      } catch {
        // Ignore cleanup errors on mock client
      }
    }
  };
};
