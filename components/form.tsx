"use client";

import { useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

const inputClass =
  "min-h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-base text-ink outline-none focus:border-forest-ink disabled:opacity-60";

/** Beschriftetes Eingabefeld. text-base (16 px) verhindert das Hineinzoomen am iPhone. */
export function Field({
  label,
  hint,
  ...props
}: { label: string; hint?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium text-muted">{label}</span>
      <input {...props} className={inputClass} />
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/** Auswahl als große Schaltflächen nebeneinander (statt Dropdown), gut mit dem Daumen bedienbar. */
export function Segmented({
  name,
  label,
  options,
  defaultValue,
}: {
  name: string;
  label: string;
  options: { value: string; label: string }[];
  defaultValue: string;
}) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium text-muted">{label}</legend>
      <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-xl bg-surface-2 p-1">
        {options.map((o) => (
          <label key={o.value} className="relative">
            <input
              type="radio"
              name={name}
              value={o.value}
              defaultChecked={o.value === defaultValue}
              className="peer sr-only"
            />
            <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg text-[15px] font-medium text-muted transition-colors peer-checked:bg-forest peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-forest-ink">
              {o.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Ein/Aus-Schalter mit Beschreibung */
export function Switch({
  name,
  label,
  description,
  defaultChecked,
  disabled,
}: {
  name: string;
  label: string;
  description?: string;
  defaultChecked?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className={`flex min-h-12 items-center justify-between gap-4 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {description ? <span className="block text-sm text-muted">{description}</span> : null}
      </span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-ink after:transition-transform peer-checked:bg-forest-ink peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-forest-ink"
      />
    </label>
  );
}

/** Absende-Schaltfläche, die während des Speicherns gesperrt ist */
export function SubmitButton({
  children,
  pendingText = "Speichern …",
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "danger";
  className?: string;
}) {
  const { pending } = useFormStatus();
  const styles = {
    primary: "bg-forest text-ink hover:bg-[#246b45]",
    secondary: "bg-surface-2 text-ink hover:bg-line",
    danger: "border border-danger/50 text-danger hover:bg-danger/10",
  }[variant];
  return (
    <button
      type="submit"
      disabled={pending}
      className={`inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-[15px] font-semibold transition-colors disabled:opacity-60 ${styles} ${className}`}
    >
      {pending ? pendingText : children}
    </button>
  );
}

/** Rückmeldung nach dem Speichern */
export function FormMessage({ error, success }: { error?: string; success?: string }) {
  if (error)
    return (
      <p role="alert" className="text-sm text-danger">
        {error}
      </p>
    );
  if (success)
    return (
      <p role="status" className="text-sm text-forest-ink">
        {success}
      </p>
    );
  return null;
}

/**
 * Zugangsdaten zum Weitergeben, z. B. per WhatsApp.
 * Am Handy öffnet „Teilen“ das normale Teilen-Menü, am PC wird kopiert.
 */
export function CredentialsBox({
  name,
  username,
  password,
  appUrl,
}: {
  name: string;
  username: string;
  password: string;
  appUrl: string;
}) {
  const [copied, setCopied] = useState(false);
  const text = `Servus ${name.split(" ")[0]}! Dein Zugang zur Schnalzer-App Anthering IV:\n${appUrl}\nBenutzername: ${username}\nPasswort: ${password}\nBitte ändere das Passwort nach dem ersten Anmelden unter „Mein Konto“.`;

  async function share() {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // abgebrochen oder nicht erlaubt: dann kopieren
      }
    }
    await copy();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-forest bg-forest/25 p-4">
      <p className="font-semibold">Zugangsdaten für {name}</p>
      <p className="mt-1 text-sm text-muted">Das Passwort wird nur jetzt angezeigt. Gib es gleich weiter.</p>
      <dl className="mt-3 flex flex-col gap-2">
        <div>
          <dt className="text-sm text-muted">Benutzername</dt>
          <dd className="select-all break-words font-mono text-base font-medium">{username}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Passwort</dt>
          <dd className="select-all break-words font-mono text-base font-medium">{password}</dd>
        </div>
      </dl>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={share}
          className="min-h-12 rounded-xl bg-forest text-[15px] font-semibold text-ink hover:bg-[#246b45]"
        >
          Teilen
        </button>
        <button
          type="button"
          onClick={copy}
          className="min-h-12 rounded-xl bg-surface-2 text-[15px] font-semibold text-ink hover:bg-line"
        >
          {copied ? "Kopiert ✓" : "Kopieren"}
        </button>
      </div>
    </div>
  );
}
