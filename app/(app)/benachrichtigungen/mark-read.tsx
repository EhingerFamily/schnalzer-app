"use client";

import { useEffect } from "react";
import { markAllRead } from "./actions";

/** Beim Öffnen der Seite gelten alle Benachrichtigungen als gelesen (die Punkte bleiben bis zum nächsten Laden sichtbar) */
export function MarkAllRead() {
  useEffect(() => {
    markAllRead().then(() => window.dispatchEvent(new Event("notifications-read")));
  }, []);
  return null;
}
