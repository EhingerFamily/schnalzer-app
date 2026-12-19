import type { ReactNode } from "react";

/** Überschrift einer Seite */
export function PageHeader({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {subtitle ? <p className="mt-1 text-[15px] text-muted">{subtitle}</p> : null}
    </header>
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
