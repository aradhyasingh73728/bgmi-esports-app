const https = require("https");
const http = require("http");
const { URL } = require("url");

const DEFAULT_TOURNAMENT_ORIGIN =
  process.env.REACT_APP_TOURNAMENT_API_URL ||
  "https://create-tournament-server-5005.onrender.com";

module.exports = function setupProxy(app) {
  app.use("/api/tournament-proxy", (req, res) => {
    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    const upstreamBase = DEFAULT_TOURNAMENT_ORIGIN.replace(/\/+$/, "");
    const targetPath = req.url.startsWith("/") ? req.url : `/${req.url}`;

    let targetUrl;
    try {
      targetUrl = new URL(`${upstreamBase}${targetPath}`);
    } catch {
      res.status(400).json({ success: false, error: "Invalid upstream URL." });
      return;
    }

    const client = targetUrl.protocol === "https:" ? https : http;
    const headers = {
      Accept: req.headers.accept || "application/json",
      Origin: "http://localhost:3000",
    };

    if (req.headers.authorization) {
      headers.Authorization = req.headers.authorization;
    }
    if (req.headers["content-type"]) {
      headers["Content-Type"] = req.headers["content-type"];
    }

    const upstreamReq = client.request(
      targetUrl,
      {
        method: req.method,
        headers,
        timeout: 25000,
      },
      (upstreamRes) => {
        res.status(upstreamRes.statusCode || 502);
        const contentType = upstreamRes.headers["content-type"];
        if (contentType) {
          res.setHeader("Content-Type", contentType);
        }
        res.setHeader("Cache-Control", "no-store");
        upstreamRes.pipe(res);
      }
    );

    upstreamReq.on("timeout", () => {
      upstreamReq.destroy();
      if (!res.headersSent) {
        res.status(504).json({
          success: false,
          error: "Tournament server timed out. Please retry.",
        });
      }
    });

    upstreamReq.on("error", () => {
      if (!res.headersSent) {
        res.status(502).json({
          success: false,
          error: "Unable to reach tournament backend server.",
        });
      }
    });

    if (req.method !== "GET" && req.method !== "HEAD") {
      req.pipe(upstreamReq);
    } else {
      upstreamReq.end();
    }
  });
};
