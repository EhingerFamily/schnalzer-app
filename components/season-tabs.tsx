import Link from "next/link";

/** Auswahl der Saison als waagrecht wischbare Leiste (neueste zuerst) */
export function SeasonTabs({
  seasons,
  active,
  hrefFor,
}: {
  seasons: { id: string; label: string }[];
  active: string | null;
  hrefFor: (id: string) => string;
}) {
  if (seasons.length <= 1) return null;
  return (
    <nav aria-label="Saison" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {seasons.map((s) => (
        <Link
          key={s.id}
          href={hrefFor(s.id)}
          aria-current={s.id === active ? "page" : undefined}
          className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-[15px] font-medium ${
            s.id === active ? "bg-forest text-ink" : "bg-surface-2 text-muted"
          }`}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
