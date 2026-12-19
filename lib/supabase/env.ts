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
    // Nur die Art des Fehlers melden, nie den Wert selbst
    const scheme = /^([a-z][a-z0-9+.-]*):\/\//i.exec(url)?.[1]?.toLowerCase();
    let hint: string | null = null;
    if (/^["']|["']$/.test(url)) hint = "steht in Anführungszeichen – bitte ohne \" eintragen";
    else if (/\s/.test(url)) hint = "enthält Leerzeichen oder Zeilenumbrüche";
    else if (scheme === "postgres" || scheme === "postgresql")
      hint = "enthält die Datenbank-Verbindung (postgresql://…) statt der Project URL";
    else if (url.startsWith("sb_") || url.startsWith("eyJ")) hint = "enthält einen Schlüssel statt der Adresse";
    else if (!scheme) hint = "beginnt nicht mit https://";
    else if (!parsed || (parsed.protocol !== "https:" && parsed.protocol !== "http:"))
      hint = `beginnt mit ${scheme}:// statt mit https://`;
    else if (parsed.pathname !== "/" && parsed.pathname !== "")
      hint = "hat etwas hinter .supabase.co (nur https://xxxx.supabase.co eintragen)";
    else if (!parsed.hostname.endsWith(".supabase.co"))
      hint = "endet nicht auf .supabase.co";

    if (hint) {
      problems.push({ name: "NEXT_PUBLIC_SUPABASE_URL", problem: `${hint} (richtig: https://xxxx.supabase.co)` });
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
