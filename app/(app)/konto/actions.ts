"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { checkPassword } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

export interface AccountState {
  error?: string;
  success?: string;
}

export async function updateOwnName(_prev: AccountState, formData: FormData): Promise<AccountState> {
  const me = await requireMember();
  const displayName = String(formData.get("display_name") ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!displayName) return { error: "Bitte einen Namen eingeben." };
  if (displayName.length > 80) return { error: "Der Name ist zu lang." };

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ display_name: displayName }).eq("id", me.id);
  if (error) return { error: `Speichern nicht möglich (${error.code ?? "unbekannt"}).` };
  revalidatePath("/", "layout");
  return { success: "Name gespeichert." };
}

export async function changeOwnPassword(_prev: AccountState, formData: FormData): Promise<AccountState> {
  await requireMember();
  const password = String(formData.get("password") ?? "");
  const repeat = String(formData.get("password_repeat") ?? "");
  const problem = checkPassword(password);
  if (problem) return { error: problem };
  if (password !== repeat) return { error: "Die beiden Passwörter stimmen nicht überein." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    console.error("Passwort ändern fehlgeschlagen:", error.code, error.message);
    if (error.code === "same_password") return { error: "Das ist schon dein aktuelles Passwort." };
    if (error.code === "weak_password") return { error: "Das Passwort ist zu schwach. Bitte ein längeres wählen." };
    if (error.code === "reauthentication_needed")
      return { error: "Bitte melde dich ab und wieder an, dann klappt das Ändern." };
    return { error: `Ändern nicht möglich (${error.code ?? "unbekannt"}).` };
  }
  return { success: "Passwort geändert. Ab jetzt gilt das neue." };
}
