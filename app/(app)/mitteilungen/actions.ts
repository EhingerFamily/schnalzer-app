"use server";

import { revalidatePath } from "next/cache";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { announcementMessage } from "@/lib/notifications";
import { notify } from "@/lib/notifications/send";
import { createClient } from "@/lib/supabase/server";

export interface ActionState {
  error?: string;
  success?: string;
  /** Zählt hoch, damit das Formular nach dem Senden geleert wird */
  sent?: number;
}

const UUID = /^[0-9a-f-]{36}$/i;

export async function postAnnouncement(prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireMember();
  if (!canManageTrainings(me)) return { error: "Mitteilungen schreiben Coach und Admins." };
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const body = String(formData.get("body") ?? "").trim().slice(0, 2000);
  const pinned = formData.get("pinned") === "on";
  const push = formData.get("notify") === "on";
  if (!title) return { error: "Bitte einen Titel eingeben." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .insert({ title, body, pinned, author_id: me.id })
    .select("id")
    .single();
  if (error || !data) {
    console.error("Mitteilung speichern fehlgeschlagen:", error?.code, error?.message);
    return { error: `Speichern nicht möglich (${error?.code ?? "unbekannt"}).` };
  }
  let info = "";
  if (push) {
    const result = await notify("all", announcementMessage({ id: data.id, title, body, author: me.displayName }), {
      exclude: [me.id],
    });
    info = result.skipped ? " Benachrichtigung nicht möglich." : ` ${result.recipients} Mitglieder benachrichtigt.`;
  }
  revalidatePath("/", "layout");
  return { success: `Mitteilung veröffentlicht.${info}`, sent: (prev.sent ?? 0) + 1 };
}

export async function togglePinned(formData: FormData): Promise<void> {
  const me = await requireMember();
  if (!canManageTrainings(me)) return;
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("announcements")
    .update({ pinned: formData.get("pinned") === "1" })
    .eq("id", id);
  if (error) console.error("Anheften fehlgeschlagen:", error.code, error.message);
  revalidatePath("/", "layout");
}

export async function deleteAnnouncement(formData: FormData): Promise<void> {
  const me = await requireMember();
  if (!canManageTrainings(me)) return;
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("announcements").delete().eq("id", id);
  if (error) console.error("Löschen fehlgeschlagen:", error.code, error.message);
  revalidatePath("/", "layout");
}
