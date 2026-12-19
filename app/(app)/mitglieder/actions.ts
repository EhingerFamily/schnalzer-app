"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { checkPassword, generatePassword } from "@/lib/password";
import { createAdminClient, secretKeyProblem } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { USERNAME_EMAIL_DOMAIN, isValidUsername, normalizeUsername, usernameFromEmail } from "@/lib/username";

export interface CredentialsState {
  error?: string;
  success?: string;
  credentials?: { name: string; username: string; password: string };
}

/** Ca. 100 Jahre: so lange bleibt ein deaktiviertes Konto gesperrt */
const BAN_FOREVER = "876000h";

function adminClientOrError() {
  const admin = createAdminClient();
  if (!admin) {
    return {
      admin: null,
      error: `Der Secret Key fehlt oder ist falsch (${secretKeyProblem() ?? "unbekannt"}). Siehe Anleitung im Pull Request.`,
    } as const;
  }
  return { admin, error: null } as const;
}

function readName(formData: FormData): string {
  return String(formData.get("display_name") ?? "")
    .trim()
    .replace(/\s+/g, " ");
}

export async function createMember(_prev: CredentialsState, formData: FormData): Promise<CredentialsState> {
  await requireAdmin();
  const { admin, error: keyError } = adminClientOrError();
  if (!admin) return { error: keyError };

  const displayName = readName(formData);
  if (!displayName) return { error: "Bitte einen Namen eingeben." };
  if (displayName.length > 80) return { error: "Der Name ist zu lang." };

  const username = normalizeUsername(String(formData.get("username") ?? "") || displayName);
  if (!isValidUsername(username)) {
    return { error: "Der Benutzername darf nur Buchstaben a–z, Ziffern, Punkt, - und _ enthalten." };
  }

  const password = String(formData.get("password") ?? "") || generatePassword();
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };

  const memberType = formData.get("member_type") === "coach" ? "coach" : "schnalzer";
  const isAdmin = formData.get("is_admin") === "on";

  const { data, error } = await admin.auth.admin.createUser({
    email: `${username}@${USERNAME_EMAIL_DOMAIN}`,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName, member_type: memberType },
  });
  if (error || !data.user) {
    console.error("Mitglied anlegen fehlgeschlagen:", error?.code, error?.message);
    if (error?.code === "email_exists" || error?.code === "user_already_exists") {
      return { error: `Den Benutzernamen „${username}“ gibt es schon. Bitte einen anderen wählen.` };
    }
    if (error?.code === "weak_password") return { error: "Das Passwort ist Supabase zu schwach. Bitte ein längeres wählen." };
    return { error: `Anlegen nicht möglich (${error?.code ?? "unbekannt"}).` };
  }

  // Das Profil legt die Datenbank automatisch an; Admin-Recht hier nachtragen
  if (isAdmin) {
    await admin.from("profiles").update({ is_admin: true }).eq("id", data.user.id);
  }

  revalidatePath("/", "layout");
  return { credentials: { name: displayName, username, password } };
}

export interface UpdateState {
  error?: string;
  success?: string;
}

export async function updateMember(_prev: UpdateState, formData: FormData): Promise<UpdateState> {
  const me = await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const displayName = readName(formData);
  if (!id) return { error: "Mitglied nicht gefunden." };
  if (!displayName) return { error: "Bitte einen Namen eingeben." };
  if (displayName.length > 80) return { error: "Der Name ist zu lang." };

  const memberType = formData.get("member_type") === "coach" ? "coach" : "schnalzer";
  const isAdmin = formData.get("is_admin") === "on";
  const active = formData.get("active") === "on";

  if (id === me.id && (!isAdmin || !active)) {
    return { error: "Du kannst dir selbst das Admin-Recht nicht nehmen und dich nicht deaktivieren." };
  }

  const supabase = await createClient();
  const { data: before } = await supabase.from("profiles").select("active").eq("id", id).maybeSingle();
  if (!before) return { error: "Mitglied nicht gefunden." };

  const statusChanged = before.active !== active;
  const keyCheck = statusChanged ? adminClientOrError() : null;
  if (keyCheck && !keyCheck.admin) return { error: keyCheck.error };

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, member_type: memberType, is_admin: isAdmin, active })
    .eq("id", id);
  if (error) {
    console.error("Mitglied speichern fehlgeschlagen:", error.code, error.message);
    if (error.code === "23514") return { error: "Es muss mindestens ein aktiver Administrator bleiben." };
    return { error: `Speichern nicht möglich (${error.code ?? "unbekannt"}).` };
  }

  // Login sperren bzw. entsperren, damit ein deaktiviertes Mitglied sich nicht mehr anmelden kann
  if (keyCheck?.admin) {
    const { error: banError } = await keyCheck.admin.auth.admin.updateUserById(id, {
      ban_duration: active ? "none" : BAN_FOREVER,
    });
    if (banError) {
      console.error("Sperren/Entsperren fehlgeschlagen:", banError.code, banError.message);
      revalidatePath("/", "layout");
      return { error: `Gespeichert, aber der Login konnte nicht ${active ? "entsperrt" : "gesperrt"} werden (${banError.code ?? "unbekannt"}).` };
    }
  }

  revalidatePath("/", "layout");
  return { success: active ? "Gespeichert." : "Gespeichert. Das Konto ist jetzt deaktiviert und kann sich nicht mehr anmelden." };
}

export async function resetPassword(_prev: CredentialsState, formData: FormData): Promise<CredentialsState> {
  await requireAdmin();
  const { admin, error: keyError } = adminClientOrError();
  if (!admin) return { error: keyError };

  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "") || generatePassword();
  const pwError = checkPassword(password);
  if (pwError) return { error: pwError };

  const { data, error } = await admin.auth.admin.updateUserById(id, { password });
  if (error || !data.user) {
    console.error("Passwort zurücksetzen fehlgeschlagen:", error?.code, error?.message);
    return { error: `Zurücksetzen nicht möglich (${error?.code ?? "unbekannt"}).` };
  }

  const name = readName(formData) || String(data.user.user_metadata?.display_name ?? "") || "Mitglied";
  const email = data.user.email ?? "";
  return { credentials: { name, username: usernameFromEmail(email) ?? email, password } };
}
