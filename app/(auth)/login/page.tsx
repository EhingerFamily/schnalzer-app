import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

export default function LoginPage() {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-5">
      <LoginForm />
      <p className="mt-5 text-center text-sm text-muted">
        Noch kein Zugang? Ein Administrator schickt dir eine Einladung per E-Mail.
      </p>
    </div>
  );
}
