"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { toLoginEmail } from "@/lib/username";

export interface LoginState {
  error?: string;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const input = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  if (!input.trim() || !password) return { error: "Bitte Benutzername und Passwort eingeben." };

  const email = toLoginEmail(input);
  if (!email) return { error: "Benutzername oder Passwort stimmt nicht." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Benutzername oder Passwort stimmt nicht." };

  redirect("/dashboard");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
