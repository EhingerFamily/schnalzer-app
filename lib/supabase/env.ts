/**
 * Liest die öffentlichen Supabase-Werte aus .env.local (bzw. Vercel)
 * und prüft, ob sie plausibel sind. Fehlen sie oder sind sie falsch,
 * läuft die App trotzdem und zeigt auf /einrichtung, was nicht passt,
 * statt mit „Internal Server Error“ abzustürzen.
 * Es werden nur NAMEN von Variablen gemeldet, nie ihre Werte.
 */
export interface EnvProblem {
  name: string;
  problem: string;
}

export function checkSupabaseEnv(): EnvProblem[] {
  const problems: EnvProblem[] = [];
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url) {
    problems.push({ name: "NEXT_PUBLIC_SUPABASE_URL", problem: "fehlt" });
  } else {
    let parsed: URL | null = null;
    try {
      parsed = new URL(url);
    } catch {
      parsed = null;
    }
    if (!parsed || parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      problems.push({
        name: "NEXT_PUBLIC_SUPABASE_URL",
        problem: "ist keine gültige Adresse (muss so aussehen: https://xxxx.supabase.co)",
      });
    } else if (parsed.pathname !== "/" && parsed.pathname !== "") {
      problems.push({
        name: "NEXT_PUBLIC_SUPABASE_URL",
        problem: "hat etwas hinter .supabase.co (nur https://xxxx.supabase.co eintragen)",
      });
    }
  }

  if (!key) {
    problems.push({ name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", problem: "fehlt" });
  } else if (key.startsWith("sb_secret_")) {
    problems.push({
      name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
      problem: "enthält den Secret key – hier gehört der Publishable key (sb_publishable_…) hin",
    });
  } else if (/\s/.test(key)) {
    problems.push({ name: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", problem: "enthält Leerzeichen oder Zeilenumbrüche" });
  }

  return problems;
}

export function getSupabaseEnv(): { url: string; key: string } | null {
  if (checkSupabaseEnv().length > 0) return null;
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/$/, ""),
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!.trim(),
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnv() !== null;
}
