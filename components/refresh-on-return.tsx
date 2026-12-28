"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Holt frische Daten, wenn jemand zur App zurückkommt (am Handy bleibt sie
 * oft stundenlang im Hintergrund offen) oder zurückwischt. Sonst bliebe die
 * alte Ansicht stehen, obwohl andere inzwischen etwas eingetragen haben.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const pathname = usePathname();
  const current = useRef(pathname);
  const wentBack = useRef(false);

  useEffect(() => {
    // Beim Eintragen eines Tages nichts austauschen: Der Editor vergleicht mit
    // dem geladenen Stand, um zu erkennen, ob etwas geändert wurde.
    const refresh = () => {
      if (!current.current.startsWith("/verfuegbarkeit/tag/")) router.refresh();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) refresh();
    };
    const onPopState = () => {
      wentBack.current = true;
      // Nur ?woche= geändert: Der Pfad bleibt gleich, der Effekt unten läuft dann nicht
      if (window.location.pathname === current.current) {
        wentBack.current = false;
        setTimeout(refresh);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("popstate", onPopState);
    };
  }, [router]);

  // Zurück auf einen anderen Pfad: erst auffrischen, wenn die Seite gewechselt hat
  useEffect(() => {
    current.current = pathname;
    if (!wentBack.current) return;
    wentBack.current = false;
    if (!pathname.startsWith("/verfuegbarkeit/tag/")) router.refresh();
  }, [pathname, router]);

  return null;
}
