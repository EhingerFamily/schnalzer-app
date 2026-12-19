import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = { title: "Einrichtung" };

/** Wird angezeigt, solange die Supabase-Zugangsdaten in .env.local fehlen. */
export default function SetupPage() {
  if (isSupabaseConfigured()) redirect("/dashboard");

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5 text-[15px] leading-relaxed">
      <h2 className="text-lg font-semibold">Fast geschafft</h2>
      <p className="mt-2 text-muted">
        Die App läuft, aber die Verbindung zur Datenbank fehlt noch. So richtest du sie ein:
      </p>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-muted">
        <li>
          In Supabase unter <span className="text-ink">Project Settings</span> die Project URL und den Publishable Key
          holen.
        </li>
        <li>
          In Vercel unter <span className="text-ink">Settings → Environment Variables</span> eintragen:{" "}
          <code className="text-ink">NEXT_PUBLIC_SUPABASE_URL</code> und{" "}
          <code className="text-ink">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>.
        </li>
        <li>
          In Vercel unter <span className="text-ink">Deployments</span> beim obersten Eintrag auf{" "}
          <span className="text-ink">⋯ → Redeploy</span> klicken.
        </li>
      </ol>
      <p className="mt-4 text-muted">Die genaue Anleitung steht in der README.md.</p>
    </div>
  );
}
