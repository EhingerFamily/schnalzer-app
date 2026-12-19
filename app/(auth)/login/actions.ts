"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { toLoginEmail } from "@/lib/username";

export interface LoginState {
  error?: string;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // "email" als Rückfall für noch zwischengespeicherte ältere Login-Seiten
  const input = String(formData.get("username") ?? formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!input.trim() || !password) return { error: "Bitte Benutzername und Passwort eingeben." };

  const email = toLoginEmail(input);
  if (!email) return { error: "Benutzername oder Passwort stimmt nicht." };

  // Falsche oder fehlende Zugangsdaten: zur Einrichtungsseite statt Serverfehler
  if (!isSupabaseConfigured()) redirect("/einrichtung");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    console.error("Login fehlgeschlagen:", error.code, error.status, error.message);
    if (error.code === "email_not_confirmed") {
      return { error: "Dieser Zugang ist noch nicht bestätigt. Ein Administrator muss ihn in Supabase bestätigen." };
    }
    if (error.code === "user_banned") {
      return { error: "Dieser Zugang ist deaktiviert. Bitte melde dich bei einem Administrator." };
    }
    if (error.code === "invalid_credentials") {
      return { error: "Benutzername oder Passwort stimmt nicht." };
    }
    return { error: `Anmeldung nicht möglich (${error.code ?? error.status ?? "unbekannt"}). Bitte später erneut versuchen.` };
  }

  redirect("/dashboard");
}

export async function logout() {
  if (!isSupabaseConfigured()) redirect("/einrichtung");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
