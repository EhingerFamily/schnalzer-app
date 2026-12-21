import "server-only";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";

/**
 * Supabase-Verbindung für Server-Komponenten und Server-Aktionen.
 * Arbeitet im Namen des eingeloggten Mitglieds, d. h. die
 * Row-Level-Security-Regeln der Datenbank gelten.
 */
export async function createClient() {
  // cookies() zuerst: macht die Seite zu einer pro Anfrage erzeugten Seite
  const cookieStore = await cookies();
  const env = getSupabaseEnv();
  if (!env) throw new Error("Supabase ist noch nicht eingerichtet (.env.local fehlt).");

  return createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // In Server-Komponenten dürfen keine Cookies gesetzt werden.
          // Das ist in Ordnung: proxy.ts erneuert die Sitzung bei jeder Anfrage.
        }
      },
    },
  });
}

/** Eine Supabase-Verbindung: im Namen des Mitglieds oder (für den täglichen Lauf) mit dem Secret Key */
export type Db = Awaited<ReturnType<typeof createClient>>;
