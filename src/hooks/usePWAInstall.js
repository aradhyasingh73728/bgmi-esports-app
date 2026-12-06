import { useState, useEffect, useCallback } from "react";

const DISMISS_KEY = "crimson_pwa_dismissed_at";
const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export const usePWAInstall = () => {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const checkStandalone = () => {
      try {
        const standalone =
          window.matchMedia?.("(display-mode: standalone)")?.matches ||
          window.navigator?.standalone === true;
        setIsInstalled(Boolean(standalone));
      } catch {
        setIsInstalled(false);
      }
    };

    checkStandalone();

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (outcome === "accepted") {
        setIsInstalled(true);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [deferredPrompt]);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    canInstall: Boolean(deferredPrompt) && !isInstalled,
    showBanner: Boolean(deferredPrompt) && !isInstalled && !dismissed,
    isInstalled,
    promptInstall,
    dismissBanner,
  };
};
