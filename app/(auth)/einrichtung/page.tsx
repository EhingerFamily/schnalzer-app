import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import { checkSupabaseEnv } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Einrichtung" };

/** Zeigt, welche Supabase-Einstellung fehlt oder falsch ist (nur Namen, nie Werte). */
export default async function SetupPage() {
  await connection(); // bei jedem Aufruf neu prüfen, nicht beim Bauen
  const problems = checkSupabaseEnv();

  if (problems.length === 0) {
    return (
      <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-[15px] leading-relaxed">
        <h2 className="text-lg font-semibold">Alles eingerichtet</h2>
        <p className="mt-2 text-muted">Die Verbindung zur Datenbank ist eingetragen.</p>
        <Link href="/login" className="mt-4 inline-block text-forest-ink underline underline-offset-4">
          Zur Anmeldung
        </Link>
      </div>
    );
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-[15px] leading-relaxed">
      <h2 className="text-lg font-semibold">Fast geschafft</h2>
      <p className="mt-2 text-muted">Die App läuft, aber bei der Verbindung zur Datenbank passt noch etwas nicht:</p>
      <ul className="mt-4 space-y-2">
        {problems.map((p) => (
          <li key={p.name + p.problem} className="rounded-xl bg-surface-2 px-3 py-2">
            <code className="break-all text-ink">{p.name}</code>
            <span className="text-danger"> {p.problem}</span>
          </li>
        ))}
      </ul>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-muted">
        <li>
          Werte in Supabase unter <span className="text-ink">Project Settings → Data API</span> (Project URL) und{" "}
          <span className="text-ink">API Keys</span> (Publishable key) kopieren.
        </li>
        <li>
          In Vercel unter <span className="text-ink">Settings → Environment Variables</span> korrigieren, Haken bei
          Production und Preview.
        </li>
        <li>
          In Vercel unter <span className="text-ink">Deployments</span> beim obersten Eintrag{" "}
          <span className="text-ink">⋯ → Redeploy</span> klicken.
        </li>
      </ol>
    </div>
  );
}
