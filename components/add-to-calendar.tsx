"use client";

import type { MouseEvent } from "react";

const BUTTON =
  "inline-flex min-h-12 items-center justify-center rounded-xl bg-surface-2 px-2 text-[15px] font-semibold text-ink transition-colors hover:bg-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted";

function isIos() {
  // iPads geben sich als Mac aus, haben aber einen Touchscreen
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

/** Drei Knöpfe, die ein Training in den eigenen Kalender übernehmen */
export function AddToCalendar({ google, outlookApp, ics }: { google: string; outlookApp: string; ics: string }) {
  /** In der installierten App am iPhone passiert bei Kalenderdateien nichts, deshalb dort in Safari öffnen */
  function openIcs(e: MouseEvent<HTMLAnchorElement>) {
    if (!isIos() || !window.matchMedia("(display-mode: standalone)").matches) return;
    e.preventDefault();
    window.location.href = `x-safari-${new URL(ics, window.location.origin).href}`;
  }

  /** Am Handy die Outlook-App, am Computer öffnet Outlook die Kalenderdatei */
  function openOutlook(e: MouseEvent<HTMLAnchorElement>) {
    if (!isIos() && !/Android/.test(navigator.userAgent)) return;
    e.preventDefault();
    window.location.href = outlookApp;
  }

  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <a href={google} target="_blank" rel="noopener noreferrer" className={BUTTON}>
          Google
        </a>
        <a href={ics} onClick={openIcs} className={BUTTON}>
          Apple
        </a>
        <a href={ics} onClick={openOutlook} className={BUTTON}>
          Outlook
        </a>
      </div>
      <p className="mt-3 text-sm text-muted">
        Android: meist Google. Für andere Kalender-Apps gibt es die{" "}
        <a href={ics} onClick={openIcs} className="text-forest-ink">
          Kalenderdatei
        </a>
        . Wird das Training verschoben oder abgesagt, musst du den Eintrag in deinem Kalender selbst anpassen.
      </p>
    </>
  );
}
