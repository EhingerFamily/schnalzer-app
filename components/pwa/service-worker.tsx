"use client";

import { useEffect } from "react";

/** Meldet den Service Worker an (Offline-Seite, Push-Benachrichtigungen) */
export function ServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch((error) => {
      console.error("Service Worker konnte nicht angemeldet werden:", error);
    });
  }, []);
  return null;
}

/** Läuft die App als installierte App (vom Home-Bildschirm)? */
export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isIos(): boolean {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
