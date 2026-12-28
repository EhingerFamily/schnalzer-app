import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseEnv } from "./env";

/**
 * Supabase-Verbindung mit dem Secret Key. Umgeht die Row Level Security
 * und darf Logins anlegen, Passwörter setzen und Konten sperren.
 * NUR in Server-Aktionen verwenden, die vorher requireAdmin() aufrufen, oder in
 * Routen unter app/api, die selbst begrenzen, was sie lesen und schreiben.
 */
export function createAdminClient() {
  const env = getSupabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!env || !secret) return null;
  return createClient(env.url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/** Problem mit dem Secret Key (nur der Name der Variable, nie ihr Wert), sonst null. */
export function secretKeyProblem(): string | null {
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!secret) return "SUPABASE_SECRET_KEY fehlt in Vercel";
  if (secret.startsWith("sb_publishable_"))
    return "SUPABASE_SECRET_KEY enthält den Publishable key statt des Secret key (sb_secret_…)";
  if (/\s/.test(secret)) return "SUPABASE_SECRET_KEY enthält Leerzeichen oder Zeilenumbrüche";
  return null;
}
