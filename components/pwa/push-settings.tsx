"use client";

import { useEffect, useState } from "react";
import { deletePushSubscription, savePushSubscription, sendTestPush } from "@/app/(app)/benachrichtigungen/actions";
import { isIos, isStandalone } from "./service-worker";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Push-Benachrichtigungen auf diesem Gerät ein- und ausschalten */
export function PushSettings({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        // iPhone: Push gibt es nur in der installierten App (ab iOS 16.4)
        setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const result = await savePushSubscription({ ...json, userAgent: navigator.userAgent });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) setState("on");
      else await sub.unsubscribe();
    } catch (error) {
      console.error(error);
      setMessage({ ok: false, text: "Einschalten hat nicht geklappt. Bitte später noch einmal probieren." });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    setMessage(null);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await deletePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      setMessage({ ok: true, text: "Push ist auf diesem Gerät ausgeschaltet." });
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const result = await sendTestPush();
    setMessage({ ok: result.ok, text: result.message });
    setBusy(false);
  }

  const button = "inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-[15px] font-semibold disabled:opacity-60";

  return (
    <div className="flex flex-col gap-3 text-[15px]">
      {state === "loading" ? <p className="text-muted">Prüfe dieses Gerät …</p> : null}
      {state === "unsupported" ? (
        <p className="text-muted">Dieser Browser kann keine Push-Benachrichtigungen. Du siehst alles unter „Benachrichtigungen“ (Glocke oben).</p>
      ) : null}
      {state === "ios-install" ? (
        <p className="text-muted">
          Am iPhone kommen Push-Nachrichten nur, wenn die App am Home-Bildschirm ist: in Safari unten auf <b className="text-ink">Teilen</b>{" "}
          tippen, dann <b className="text-ink">Zum Home-Bildschirm</b>. Danach die App von dort öffnen und hier Push einschalten.
        </p>
      ) : null}
      {state === "denied" ? (
        <p className="text-muted">
          Benachrichtigungen sind für diese App in den Einstellungen des Handys oder Browsers blockiert. Dort erlauben, dann diese Seite neu
          laden.
        </p>
      ) : null}
      {state === "off" || state === "on" ? (
        !publicKey ? (
          <p className="text-muted">Push ist noch nicht eingerichtet. Ein Admin erledigt das unter Einstellungen.</p>
        ) : (
          <>
            <p className={state === "on" ? "text-forest-ink" : "text-muted"}>
              {state === "on" ? "Push ist auf diesem Gerät eingeschaltet." : "Push ist auf diesem Gerät aus."}
            </p>
            <div className="flex flex-wrap gap-2">
              {state === "on" ? (
                <>
                  <button type="button" onClick={test} disabled={busy} className={`${button} bg-forest text-ink`}>
                    Probe senden
                  </button>
                  <button type="button" onClick={disable} disabled={busy} className={`${button} bg-surface-2 text-ink`}>
                    Ausschalten
                  </button>
                </>
              ) : (
                <button type="button" onClick={enable} disabled={busy} className={`${button} bg-forest text-ink`}>
                  {busy ? "Schalte ein …" : "Push einschalten"}
                </button>
              )}
            </div>
          </>
        )
      ) : null}
      {message ? (
        <p role="status" className={`text-sm ${message.ok ? "text-forest-ink" : "text-danger"}`}>
          {message.text}
        </p>
      ) : null}
    </div>
  );
}
