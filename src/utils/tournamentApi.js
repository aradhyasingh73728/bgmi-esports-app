// src/utils/tournamentApi.js

const REMOTE_TOURNAMENT_API = (
  process.env.REACT_APP_TOURNAMENT_API_URL ||
  "https://create-tournament-server-5005.onrender.com"
).replace(/\/+$/, "");

const PROXY_PREFIX = "/api/tournament-proxy";

const normalizePath = (path) => (path.startsWith("/") ? path : `/${path}`);

/**
 * Fetches from the tournament microservice via the same-origin proxy first
 * (preventing Render 5005's 403 origin block on preview domains and removing
 * localhost:5005 dependency when testing locally), then falls back to the
 * configured remote tournament server if no proxy middleware is mounted.
 */
export const fetchTournamentApi = async (path, options = {}) => {
  const cleanPath = normalizePath(path);
  const proxyUrl = `${PROXY_PREFIX}${cleanPath}`;
  const remoteUrl = `${REMOTE_TOURNAMENT_API}${cleanPath}`;

  try {
    const proxyRes = await fetch(proxyUrl, {
      cache: "no-store",
      ...options,
    });
    const contentType = String(proxyRes.headers.get("content-type") || "").toLowerCase();

    // If dev proxy handled the request (JSON response or explicit API error status), use it.
    if (contentType.includes("application/json")) {
      return proxyRes;
    }
  } catch {
    // Fall back to direct upstream URL if same-origin proxy is unavailable
  }

  return fetch(remoteUrl, {
    cache: "no-store",
    ...options,
  });
};

export const getRemoteTournamentApiUrl = () => REMOTE_TOURNAMENT_API;
