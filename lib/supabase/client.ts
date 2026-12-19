"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";

/** Supabase-Verbindung für Komponenten, die im Browser laufen. */
export function createClient() {
  const env = getSupabaseEnv();
  if (!env) throw new Error("Supabase ist noch nicht eingerichtet (.env.local fehlt).");
  return createBrowserClient(env.url, env.key);
}
