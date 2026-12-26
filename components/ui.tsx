import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronLeftIcon } from "./icons";

/** Überschrift einer Seite, optional mit Zurück-Link und Schaltfläche rechts */
export function PageHeader({
  title,
  subtitle,
  back,
  nav,
  action,
}: {
  title: string;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  /** Rechts neben dem Zurück-Link, z. B. Pfeile zum Blättern */
  nav?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="mb-5">
      {back || nav ? (
        <div className="mb-2 flex items-center justify-between gap-3">
          {back ? (
            <Link href={back.href} className="-ml-1 inline-flex min-h-10 items-center gap-1 text-[15px] text-forest-ink">
              <ChevronLeftIcon className="size-5" />
              {back.label}
            </Link>
          ) : null}
          {nav}
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle ? <p className="mt-1 text-[15px] text-muted">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </header>
  );
}

/** Rundes Kürzel aus dem Namen, z. B. „FH“ für Florian Huber */
export function Avatar({ name, size = "md", tone = "default" }: { name: string; size?: "sm" | "md"; tone?: "default" | "coach" | "muted" }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const sizes = size === "sm" ? "size-8 text-xs" : "size-10 text-sm";
  const tones = {
    default: "bg-surface-2 text-ink",
    coach: "bg-forest text-ink",
    muted: "bg-surface-2 text-muted",
  }[tone];
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sizes} ${tones}`}>
      {initials}
    </span>
  );
}

/** Kleines Etikett, z. B. „Coach“ oder „Admin“ */
export function Badge({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "green" | "gold" | "danger" }) {
  const tones = {
    default: "bg-surface-2 text-muted",
    green: "bg-forest text-ink",
    gold: "bg-surface-2 text-gold",
    danger: "bg-danger/15 text-danger",
  }[tone];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${tones}`}>{children}</span>;
}

/** Hinweisbox, z. B. wenn etwas noch eingerichtet werden muss */
export function Notice({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "danger" }) {
  return (
    <div
      role="status"
      className={`rounded-[var(--radius-card)] border p-4 text-[15px] leading-relaxed ${
        tone === "danger" ? "border-danger/40 bg-danger/10" : "border-gold/40 bg-gold/10"
      }`}
    >
      {children}
    </div>
  );
}

/** Karte als Grundbaustein aller Seiten */
export function Card({
  title,
  action,
  children,
  className = "",
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5 ${className}`}>
      {title ? (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Hinweis für Bereiche, die in einer späteren Phase gebaut werden */
export function ComingSoon({ phase, children }: { phase: number; children: ReactNode }) {
  return (
    <Card>
      <span className="inline-flex rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-gold">
        Phase {phase}
      </span>
      <div className="mt-3 text-[15px] leading-relaxed text-muted">{children}</div>
    </Card>
  );
}

/** Große, gut tippbare Schaltfläche */
export function Button({
  children,
  variant = "primary",
  type = "button",
  className = "",
}: {
  children: ReactNode;
  variant?: "primary" | "secondary";
  type?: "button" | "submit";
  className?: string;
}) {
  const styles =
    variant === "primary"
      ? "bg-forest text-ink hover:bg-[#246b45] focus-visible:outline-forest-ink"
      : "bg-surface-2 text-ink hover:bg-line focus-visible:outline-muted";
  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center rounded-xl px-5 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}
