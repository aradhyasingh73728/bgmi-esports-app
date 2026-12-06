// src/utils/security.js

const STORAGE_KEY = "bgmi_user";

export const parseJwtPayload = (token) => {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const json = atob(padded);
    return JSON.parse(json);
  } catch {
    return null;
  }
};

export const isTokenExpired = (token) => {
  if (!token || typeof token !== "string") return false;
  const payload = parseJwtPayload(token);
  if (!payload || typeof payload.exp !== "number") return false;
  return payload.exp * 1000 <= Date.now();
};

export const clearStoredSession = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new CustomEvent("crimson-session-change", { detail: null }));
  } catch {
    // Ignore storage access errors
  }
};

export const getStoredSession = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object") {
      clearStoredSession();
      return null;
    }

    const email = parsed.email || parsed.user?.email;
    const profileId = parsed.profile_id || parsed.user?.profile_id;

    if (!email || !profileId) {
      clearStoredSession();
      return null;
    }

    const activeToken =
      parsed.backend_token ||
      parsed.user?.backend_token ||
      parsed.token ||
      parsed.user?.token ||
      "";

    if (activeToken && isTokenExpired(activeToken)) {
      clearStoredSession();
      return null;
    }

    return parsed;
  } catch {
    clearStoredSession();
    return null;
  }
};

export const setStoredSession = (userData) => {
  if (!userData || typeof userData !== "object") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    window.dispatchEvent(new CustomEvent("crimson-session-change", { detail: userData }));
  } catch {
    // Ignore storage quota errors
  }
};

export const getAuthToken = () => {
  const session = getStoredSession();
  return String(
    session?.backend_token ||
      session?.user?.backend_token ||
      session?.token ||
      session?.user?.token ||
      ""
  ).trim();
};

export const getAuthHeaders = (extra = {}) => {
  const token = getAuthToken();
  return token
    ? { ...extra, Authorization: `Bearer ${token}` }
    : { ...extra };
};

export const getProfileId = () => {
  const session = getStoredSession();
  return session?.profile_id || session?.user?.profile_id || "";
};

export const sanitizeUrl = (url, fallback = "") => {
  if (!url || typeof url !== "string") return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;

  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (["http:", "https:", "upi:"].includes(parsed.protocol)) {
      return trimmed;
    }
    return fallback;
  } catch {
    return fallback;
  }
};

export const validateEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());

export const validateBgmiId = (id) =>
  /^\d{6,15}$/.test(String(id || "").trim());

export const validateUtr = (utr) =>
  /^[A-Za-z0-9]{10,22}$/.test(String(utr || "").trim());

export const validateIfsc = (ifsc) =>
  /^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(ifsc || "").trim().toUpperCase());

export const validateBankAccount = (acc) =>
  /^\d{9,18}$/.test(String(acc || "").trim());

export const validateUploadFile = (
  file,
  {
    maxBytes = 5 * 1024 * 1024,
    allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"],
  } = {}
) => {
  if (!file) return { valid: false, message: "No file selected." };
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      message: "Invalid file type. Only JPG, PNG, WEBP, or GIF allowed.",
    };
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      message: `File exceeds ${mb}MB size limit.`,
    };
  }
  return { valid: true, message: "" };
};
