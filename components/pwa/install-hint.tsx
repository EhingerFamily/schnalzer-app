"use client";

import { useEffect, useState } from "react";
import { isIos, isStandalone } from "./service-worker";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const KEY = "install-hint-dismissed";

/** Hinweis „App auf den Home-Bildschirm“, bis sie installiert oder weggeklickt ist */
export function InstallHint() {
  const [mode, setMode] = useState<"hidden" | "ios" | "prompt" | "other">("hidden");
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);

  useEffect(() => {
    if (isStandalone() || localStorage.getItem(KEY)) return;
    const mobile = window.matchMedia("(max-width: 1023px)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hängt vom Gerät ab, erst im Browser bekannt
    if (isIos()) setMode("ios");
    else if (mobile) setMode("other");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
      setMode("prompt");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (mode === "hidden") return null;

  function dismiss() {
    localStorage.setItem(KEY, "1");
    setMode("hidden");
  }

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setMode("hidden");
  }

  return (
    <section className="rounded-[var(--radius-card)] border border-forest-ink/40 bg-forest/25 p-4 text-[15px]">
      <p className="font-semibold">Als App aufs Handy</p>
      {mode === "ios" ? (
        <p className="mt-1 text-muted">
          In Safari unten auf <b className="text-ink">Teilen</b> tippen und <b className="text-ink">Zum Home-Bildschirm</b> wählen. Dann
          startet die App wie jede andere und kann Push-Nachrichten schicken.
        </p>
      ) : mode === "prompt" ? (
        <p className="mt-1 text-muted">Installieren, dann startet die App wie jede andere und kann Push-Nachrichten schicken.</p>
      ) : (
        <p className="mt-1 text-muted">
          Im Browser-Menü (⋮) <b className="text-ink">App installieren</b> oder <b className="text-ink">Zum Startbildschirm</b> wählen.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {mode === "prompt" ? (
          <button type="button" onClick={install} className="min-h-11 rounded-xl bg-forest px-4 font-semibold text-ink">
            Installieren
          </button>
        ) : null}
        <button
          type="button"
          onClick={dismiss}
          className={`min-h-11 rounded-xl px-4 font-medium text-muted ${mode === "prompt" ? "" : "-ml-4"}`}
        >
          Nicht mehr zeigen
        </button>
      </div>
    </section>
  );
}
