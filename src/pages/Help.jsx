import React, { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import {
  Headphones,
  ShieldCheck,
  Send,
  ImagePlus,
  AlertCircle,
  X,
  CheckCheck,
  Check,
  Lock,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "../supabaseClient";
import { useToast } from "../context/ToastContext";
import {
  getStoredSession,
  getAuthHeaders,
  validateUploadFile,
  sanitizeUrl,
} from "../utils/security";
import { subscribeTableChanges } from "../utils/realtimeSync";
import "./Help.css";

const isLocalhost =
  window.location.hostname === "localhost" ||
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "[::1]";

const SUPPORT_API_URL = isLocalhost
  ? "http://localhost:5006"
  : "https://c-support-server-5006.onrender.com";

const SUPPORT_STORAGE_BUCKET =
  process.env.REACT_APP_SUPPORT_BUCKET || "BGMI";

const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const Help = () => {
  const toast = useToast();
  const [user, setUser] = useState(null);
  const [chat, setChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const parsedUser = getStoredSession();
    if (!parsedUser?.profile_id && !parsedUser?.id) {
      setUser(null);
      setLoading(false);
      return;
    }

    setUser({
      ...parsedUser,
      supportProfileId: parsedUser.profile_id || parsedUser.id,
    });
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end",
    });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    if (!user?.supportProfileId) return undefined;
    let cancelled = false;

    const getOrCreateChat = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(`${SUPPORT_API_URL}/api/support/chat`, {
          method: "POST",
          headers: getAuthHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({
            profile_id: user.supportProfileId,
          }),
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.success) {
          throw new Error(result.error || "Unable to load support chat.");
        }

        if (!cancelled) {
          setChat(result.chat);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Unable to connect to support chat.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    getOrCreateChat();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const fetchChatMessages = useCallback(async (chatId, silent = false) => {
    if (!chatId) return;
    try {
      if (!silent) setError("");
      const response = await fetch(
        `${SUPPORT_API_URL}/api/support/messages/${chatId}`,
        { headers: getAuthHeaders({ Accept: "application/json" }), cache: "no-store" }
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to load messages.");
      }
      setMessages((prev) => {
        const next = Array.isArray(result.messages) ? result.messages : [];
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
    } catch (err) {
      if (!silent) {
        setError(err.message || "Unable to load messages.");
      }
    }
  }, []);

  useEffect(() => {
    if (!chat?.id) return undefined;
    fetchChatMessages(chat.id, false);
    return undefined;
  }, [chat, fetchChatMessages]);

  useEffect(() => {
    if (!chat?.id) return undefined;

    const unsub = subscribeTableChanges({
      channelPrefix: "support-chat",
      table: "support_messages",
      event: "INSERT",
      filter: `chat_id=eq.${chat.id}`,
      pollIntervalMs: 6000,
      onEvent: (payload) => {
        const newMessage = payload?.new;
        if (!newMessage) return;
        setMessages((previous) => {
          if (previous.some((item) => item.id === newMessage.id)) {
            return previous;
          }
          return [...previous, newMessage].sort(
            (a, b) => new Date(a.created_at) - new Date(b.created_at)
          );
        });
      },
      onSync: (status) => {
        if (status === "resumed" || status === "online" || status === "poll") {
          fetchChatMessages(chat.id, true);
        }
      },
    });

    return () => unsub();
  }, [chat, fetchChatMessages]);

  useEffect(() => {
    if (!isSupabaseConfigured || !chat?.id || !user?.supportProfileId) return;

    const markMessagesRead = async () => {
      try {
        await supabase
          .from("support_messages")
          .update({ is_read: true })
          .eq("chat_id", chat.id)
          .eq("sender_type", "admin")
          .eq("is_read", false);

        await supabase
          .from("support_chats")
          .update({ user_unread_count: 0 })
          .eq("id", chat.id);
      } catch {
        // silent
      }
    };

    markMessagesRead();
  }, [chat, user, messages]);

  const formatTime = (value) => {
    if (!value) return "";
    return new Date(value).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || sending || !chat?.id || !user?.supportProfileId) return;

    setSending(true);
    setError("");

    try {
      const response = await fetch(`${SUPPORT_API_URL}/api/support/send`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          chat_id: chat.id,
          sender_id: user.supportProfileId,
          sender_type: "user",
          message: text,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to send message.");
      }

      setMessages((previous) => {
        const alreadyExists = previous.some(
          (item) => item.id === result.message.id
        );
        return alreadyExists ? previous : [...previous, result.message];
      });

      setMessage("");
      inputRef.current?.focus();
    } catch (err) {
      setError(err.message || "Unable to send message.");
      toast.error(err.message || "Unable to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !chat?.id || !user?.supportProfileId) return;

    if (!isSupabaseConfigured) {
      const msg =
        "Screenshot upload requires REACT_APP_SUPABASE_URL and REACT_APP_SUPABASE_ANON_KEY in .env (Storage bucket: " +
        SUPPORT_STORAGE_BUCKET +
        ").";
      setError(msg);
      toast.error(msg);
      event.target.value = "";
      return;
    }

    const validation = validateUploadFile(file, {
      maxBytes: 5 * 1024 * 1024,
    });
    if (!validation.valid) {
      toast.error(validation.message);
      event.target.value = "";
      return;
    }

    setSending(true);
    setError("");

    try {
      const fileExt = MIME_TO_EXT[file.type] || "jpg";
      const fileName = `${user.supportProfileId}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await supabase.storage
        .from(SUPPORT_STORAGE_BUCKET)
        .upload(fileName, file, {
          cacheControl: "3600",
          upsert: false,
          contentType: file.type,
        });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = supabase.storage
        .from(SUPPORT_STORAGE_BUCKET)
        .getPublicUrl(fileName);

      const imageUrl = publicUrlData?.publicUrl;
      if (!imageUrl) {
        throw new Error("Unable to generate image URL.");
      }

      const response = await fetch(`${SUPPORT_API_URL}/api/support/send`, {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          chat_id: chat.id,
          sender_id: user.supportProfileId,
          sender_type: "user",
          image_url: imageUrl,
        }),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) {
        throw new Error(result.error || "Unable to send image.");
      }

      setMessages((previous) => {
        const alreadyExists = previous.some(
          (item) => item.id === result.message.id
        );
        return alreadyExists ? previous : [...previous, result.message];
      });
      toast.success("Screenshot attached.");
    } catch (err) {
      setError(err.message || "Image upload failed.");
      toast.error(err.message || "Image upload failed.");
    } finally {
      setSending(false);
      event.target.value = "";
    }
  };

  return (
    <div className="ca-page-shell support-page">
      <header className="ca-page-header">
        <div>
          <span className="ca-page-eyebrow">
            <Headphones size={14} /> PLAYER DESK
          </span>
          <h1 className="ca-page-title">Help & Support</h1>
          <p className="ca-page-subtitle">
            Direct private support channel for match disputes, deposits, and payout reviews.
          </p>
        </div>

        <Link to="/rules" className="ca-btn-secondary">
          <ShieldCheck size={15} />
          <span>Tournament Rules</span>
        </Link>
      </header>

      {loading ? (
        <div className="ca-skeleton support-skeleton" />
      ) : !user ? (
        <div className="ca-empty-state">
          <div className="ca-empty-icon">
            <Lock size={24} />
          </div>
          <h3>Login Required</h3>
          <p>Please sign in to access your private player support chat.</p>
          <Link to="/login" className="ca-btn-primary">
            Go to Login
          </Link>
        </div>
      ) : (
        <section className="support-chat-card">
          <div className="support-chat-header">
            <div className="support-admin-info">
              <div className="support-admin-avatar">CA</div>
              <div className="support-admin-details">
                <h3>Crimson Arena Support</h3>
                <p>
                  <span className="support-status-dot" />
                  Live Support Channel
                </p>
              </div>
            </div>

            <div className="support-private-label">
              <Lock size={13} />
              <span>PRIVATE CHAT</span>
            </div>
          </div>

          {error && (
            <div className="support-error" role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError("")}
                aria-label="Close error"
              >
                <X size={15} />
              </button>
            </div>
          )}

          <div className="support-chat-body">
            {messages.length === 0 ? (
              <div className="support-welcome">
                <Headphones size={28} />
                <h3>Welcome to Player Support</h3>
                <p>
                  Share your tournament ID, UTR reference, or match screenshot and our team will assist you.
                </p>
              </div>
            ) : (
              <div className="support-message-list">
                {messages.map((item) => {
                  const safeImg = sanitizeUrl(item.image_url, "");
                  const isUser = item.sender_type === "user";
                  return (
                    <div
                      key={item.id}
                      className={`support-message-row ${
                        isUser ? "support-message-right" : "support-message-left"
                      }`}
                    >
                      {!isUser && (
                        <div className="support-message-avatar">CA</div>
                      )}

                      <div className="support-message-content">
                        <div className="support-message-name">
                          {isUser ? "You" : "Arena Support"}
                        </div>

                        <div className="support-message-bubble">
                          {safeImg && (
                            <img
                              src={safeImg}
                              alt="Support attachment"
                              className="support-message-image"
                            />
                          )}
                          {item.message && <span>{item.message}</span>}
                        </div>

                        <div className="support-message-time">
                          <span>{formatTime(item.created_at)}</span>
                          {isUser && (
                            <span className="support-message-tick">
                              {item.is_read ? (
                                <CheckCheck size={13} />
                              ) : (
                                <Check size={13} />
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="support-input-area" onSubmit={sendMessage}>
            <label
              className="support-attach-button"
              title="Attach screenshot (max 5MB)"
            >
              <ImagePlus size={18} />
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleImageUpload}
                disabled={sending || !chat}
                hidden
              />
            </label>

            <div className="support-input-box">
              <input
                ref={inputRef}
                type="text"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Type your message here..."
                maxLength={1000}
                autoComplete="off"
                disabled={sending || !chat}
              />
              <span className="support-character-count ca-mono">
                {message.length}/1000
              </span>
            </div>

            <button
              type="submit"
              className="ca-btn-primary support-send-button"
              disabled={!message.trim() || sending || !chat}
            >
              <Send size={15} />
              <span>{sending ? "Sending" : "Send"}</span>
            </button>
          </form>

          <div className="support-chat-footer">
            <Lock size={13} />
            <span>
              Your conversation is private between your account and Arena Operations.
            </span>
          </div>
        </section>
      )}
    </div>
  );
};

export default Help;
