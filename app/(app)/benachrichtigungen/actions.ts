"use server";

import { requireMember } from "@/lib/auth";
import { notify } from "@/lib/notifications/send";
import { createClient } from "@/lib/supabase/server";

/** Anzahl ungelesener Benachrichtigungen (für die Glocke) */
export async function unreadCount(): Promise<number> {
  const me = await requireMember();
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("profile_id", me.id)
    .is("read_at", null);
  if (error) return 0;
  return count ?? 0;
}

/** Alle eigenen Benachrichtigungen als gelesen markieren */
export async function markAllRead(): Promise<void> {
  const me = await requireMember();
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("profile_id", me.id)
    .is("read_at", null);
  if (error) console.error("Als gelesen markieren fehlgeschlagen:", error.code, error.message);
}

export interface PushResult {
  ok: boolean;
  message: string;
}

const MAX = 1000;

/** Push-Freigabe dieses Geräts speichern (vom Browser erzeugt) */
export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}): Promise<PushResult> {
  const me = await requireMember();
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > MAX || !p256dh || !auth || p256dh.length > 200 || auth.length > 100)
    return { ok: false, message: "Ungültige Push-Freigabe." };

  const supabase = await createClient();
  // Gleiches Gerät, anderer Login: alte Freigabe entfernen (endpoint ist eindeutig)
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    profile_id: me.id,
    endpoint,
    p256dh,
    auth,
    user_agent: String(sub.userAgent ?? "").slice(0, 300) || null,
  });
  if (error) {
    console.error("Push-Freigabe speichern fehlgeschlagen:", error.code, error.message);
    // Freigabe gehört noch einem anderen Mitglied (RLS verhindert das Löschen)
    if (error.code === "23505") return { ok: false, message: "Dieses Gerät ist noch für ein anderes Mitglied angemeldet." };
    return { ok: false, message: `Speichern nicht möglich (${error.code ?? "unbekannt"}).` };
  }
  return { ok: true, message: "Push ist auf diesem Gerät eingeschaltet." };
}

export async function deletePushSubscription(endpoint: string): Promise<PushResult> {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", String(endpoint).slice(0, MAX));
  if (error) return { ok: false, message: "Ausschalten nicht möglich." };
  return { ok: true, message: "Push ist auf diesem Gerät ausgeschaltet." };
}

/** Probe-Benachrichtigung an alle eigenen Geräte */
export async function sendTestPush(): Promise<PushResult> {
  const me = await requireMember();
  const result = await notify([me.id], {
    type: "announcement",
    title: "Probe",
    body: "So sieht eine Benachrichtigung der Schnalzer-App aus.",
    url: "/benachrichtigungen",
  });
  if (result.skipped) return { ok: false, message: `Nicht verschickt: ${result.skipped}.` };
  return result.pushed > 0
    ? { ok: true, message: `Gesendet an ${result.pushed} ${result.pushed === 1 ? "Gerät" : "Geräte"}.` }
    : { ok: false, message: "Kein Gerät erreicht. Ist Push oben eingeschaltet?" };
}
