import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { hinweis, code } = await searchParams;
  const fehlercode = typeof code === "string" ? code.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 20) : "";

  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      {hinweis === "inaktiv" ? (
        <p role="status" className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-gold">
          Dein Zugang ist deaktiviert. Bitte melde dich bei einem Administrator.
        </p>
      ) : null}
      {hinweis === "profil" ? (
        <p role="status" className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-gold">
          Die Anmeldung hat geklappt, aber zu deinem Zugang gibt es noch kein Mitgliedsprofil. Ein Administrator muss
          dich als Mitglied anlegen.
        </p>
      ) : null}
      {hinweis === "dbfehler" ? (
        <p role="alert" className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-danger">
          {fehlercode === "42501"
            ? "Die Datenbank verweigert den Zugriff (Fehler 42501): Die Tabellenrechte fehlen. Ein Administrator muss das Rechte-SQL im Supabase SQL Editor ausführen."
            : `Dein Profil konnte nicht geladen werden (Fehler ${fehlercode || "unbekannt"}). Bitte später erneut versuchen.`}
        </p>
      ) : null}
      <LoginForm />
      <p className="mt-5 text-center text-sm text-muted">
        Noch kein Zugang oder Passwort vergessen? Melde dich bei einem Administrator.
      </p>
    </div>
  );
}
