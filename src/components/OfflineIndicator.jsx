import React, { useState, useEffect } from "react";
import { WifiOff } from "lucide-react";
import "./OfflineIndicator.css";

const OfflineIndicator = () => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="offline-indicator-banner" role="alert">
      <WifiOff size={15} />
      <span>Offline mode — Reconnect for live lobbies and wallet updates</span>
    </div>
  );
};

export default OfflineIndicator;
