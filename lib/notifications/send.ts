import "server-only";
import * as webPush from "web-push";
import { createAdminClient } from "@/lib/supabase/admin";
import type { NotificationMessage, NotificationType } from ".";

/**
 * Benachrichtigungen verschicken: ein Eintrag pro Mitglied in `notifications`
 * (sichtbar unter „Benachrichtigungen“) und, wo freigegeben, eine
 * Push-Nachricht an jedes Gerät.
 *
 * Schreibt mit dem Secret Key, weil Mitglieder laut RLS keine
 * Benachrichtigungen für andere anlegen dürfen. Fehlt der Key oder Push ist
 * nicht eingerichtet, wird das nur protokolliert: eine Absage soll nie daran
 * scheitern, dass eine Benachrichtigung nicht rausgeht.
 */

/** Kommen sofort an, auch wenn das Handy gerade Strom spart */
const URGENT: NotificationType[] = ["training_cancelled", "training_changed", "training_reminder"];

export type Recipients = "all" | "managers" | string[];

export interface PushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

/** Push-Schlüssel aus Vercel, oder null, wenn Push noch nicht eingerichtet ist */
export function getPushConfig(): PushConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  // Pflichtangabe für Push-Dienste: eine Adresse, unter der der Absender erreichbar ist
  const subject = process.env.VAPID_SUBJECT?.trim() || "https://schnalzer-app.vercel.app";
  return { publicKey, privateKey, subject };
}

export function getPushPublicKey(): string | null {
  return getPushConfig()?.publicKey ?? null;
}

export interface SendResult {
  recipients: number;
  pushed: number;
  skipped?: string;
}

/** Gibt die IDs der aktiven Empfänger zurück */
async function resolveRecipients(
  db: NonNullable<ReturnType<typeof createAdminClient>>,
  recipients: Recipients,
  exclude: string[],
): Promise<string[]> {
  let query = db.from("profiles").select("id, member_type, is_admin").eq("active", true);
  if (Array.isArray(recipients)) {
    if (recipients.length === 0) return [];
    query = query.in("id", recipients);
  }
  const { data, error } = await query;
  if (error) {
    console.error("Empfänger lesen fehlgeschlagen:", error.code, error.message);
    return [];
  }
  return (data ?? [])
    .filter((p) => recipients !== "managers" || p.is_admin || p.member_type === "coach")
    .map((p) => p.id as string)
    .filter((id) => !exclude.includes(id));
}

export async function notify(
  recipients: Recipients,
  message: NotificationMessage,
  options: { exclude?: string[]; ttlSeconds?: number } = {},
): Promise<SendResult> {
  try {
    const db = createAdminClient();
    if (!db) {
      console.warn("Benachrichtigung nicht verschickt: SUPABASE_SECRET_KEY fehlt.");
      return { recipients: 0, pushed: 0, skipped: "SUPABASE_SECRET_KEY fehlt" };
    }
    const ids = await resolveRecipients(db, recipients, options.exclude ?? []);
    if (ids.length === 0) return { recipients: 0, pushed: 0 };

    const payload = { ...(message.payload ?? {}), url: message.url };
    const { error } = await db.from("notifications").insert(
      ids.map((profile_id) => ({
        profile_id,
        type: message.type,
        title: message.title,
        body: message.body,
        payload,
      })),
    );
    if (error) console.error("Benachrichtigungen speichern fehlgeschlagen:", error.code, error.message);

    const pushed = await pushTo(db, ids, message, options.ttlSeconds);
    return { recipients: ids.length, pushed };
  } catch (error) {
    console.error("Benachrichtigung fehlgeschlagen:", error);
    return { recipients: 0, pushed: 0, skipped: "Fehler" };
  }
}

/** Push an alle Geräte der Empfänger. Abgelaufene Freigaben werden gelöscht. */
async function pushTo(
  db: NonNullable<ReturnType<typeof createAdminClient>>,
  profileIds: string[],
  message: NotificationMessage,
  ttlSeconds = 60 * 60 * 24,
): Promise<number> {
  const config = getPushConfig();
  if (!config) return 0;
  const { data: subs, error } = await db
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("profile_id", profileIds);
  if (error) {
    console.error("Push-Freigaben lesen fehlgeschlagen:", error.code, error.message);
    return 0;
  }
  if (!subs?.length) return 0;

  const body = JSON.stringify({ title: message.title, body: message.body, url: message.url, tag: message.type });
  const results = await Promise.allSettled(
    subs.map((s) =>
      webPush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
        vapidDetails: config,
        TTL: ttlSeconds,
        urgency: URGENT.includes(message.type) ? "high" : "normal",
      }),
    ),
  );

  const gone: string[] = [];
  let ok = 0;
  results.forEach((r, i) => {
    if (r.status === "fulfilled") ok++;
    else {
      const status = (r.reason as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) gone.push(subs[i].id);
      else console.error("Push fehlgeschlagen:", status, (r.reason as Error)?.message);
    }
  });
  if (gone.length) await db.from("push_subscriptions").delete().in("id", gone);
  return ok;
}
