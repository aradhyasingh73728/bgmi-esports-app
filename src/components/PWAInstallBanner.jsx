import React from "react";
import { Download, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import "./PWAInstallBanner.css";

const PWAInstallBanner = () => {
  const { showBanner, promptInstall, dismissBanner } = usePWAInstall();

  if (!showBanner) return null;

  return (
    <aside className="pwa-install-banner" role="region" aria-label="Install Crimson Arena app">
      <div className="pwa-install-info">
        <img src="/logo192.png" alt="CRIMSON ARENA" className="pwa-install-icon" />
        <div className="pwa-install-text">
          <strong>Install CRIMSON ARENA</strong>
          <span>Launch faster in full-screen app mode</span>
        </div>
      </div>

      <div className="pwa-install-actions">
        <button type="button" className="pwa-install-btn" onClick={promptInstall}>
          <Download size={15} />
          <span>Install</span>
        </button>
        <button
          type="button"
          className="pwa-dismiss-btn"
          onClick={dismissBanner}
          aria-label="Dismiss install prompt"
        >
          <X size={16} />
        </button>
      </div>
    </aside>
  );
};

export default PWAInstallBanner;
