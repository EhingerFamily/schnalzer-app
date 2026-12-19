/**
 * Liest die öffentlichen Supabase-Werte aus .env.local (bzw. Vercel).
 * Fehlen sie, läuft die App trotzdem und zeigt einen Hinweis an,
 * statt mit einer unverständlichen Fehlermeldung abzustürzen.
 */
export function getSupabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}
