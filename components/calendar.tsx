import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { LinkPending } from "./link-pending";
import type { CoverageSlot } from "@/lib/availability";
import { addDays, formatDay } from "@/lib/time";

/** Gemeinsame Bausteine für „Verfügbarkeit“ und „Kalender“ */

export function jaenner(s: string) {
  return s.replace("Januar", "Jänner").replace("Jan.", "Jän.");
}

/** "28. Dez. – 3. Jän. 2027" */
export function weekTitle(monday: string) {
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const left = formatDay(monday, sameMonth ? "d." : "d. MMM");
  return jaenner(`${left} – ${formatDay(sunday, "d. MMM yyyy")}`);
}

export function monthTitle(month: string) {
  return jaenner(formatDay(`${month}-01`, "MMMM yyyy"));
}

export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Umschalter Woche / Monat */
export function ViewToggle({ view, weekHref, monthHref }: { view: "woche" | "monat"; weekHref: string; monthHref: string }) {
  const cls = (active: boolean) =>
    `flex min-h-10 items-center justify-center rounded-lg text-[15px] font-medium ${active ? "bg-forest text-ink" : "text-muted"}`;
  return (
    <nav aria-label="Ansicht" className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
      <Link href={weekHref} className={cls(view === "woche")} aria-current={view === "woche" ? "page" : undefined}>
        Woche
      </Link>
      <Link href={monthHref} className={cls(view === "monat")} aria-current={view === "monat" ? "page" : undefined}>
        Monat
      </Link>
    </nav>
  );
}

/** ‹ Titel › mit „Heute“ */
export function PeriodNav({
  title,
  prevHref,
  nextHref,
  todayHref,
  isCurrent,
}: {
  title: string;
  prevHref: string;
  nextHref: string;
  todayHref: string;
  isCurrent: boolean;
}) {
  const btn = "inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-ink hover:bg-line";
  return (
    <div className="flex items-center gap-2">
      <Link href={prevHref} className={btn} aria-label="Zurück">
        <LinkPending>
          <ChevronLeftIcon className="size-5" />
        </LinkPending>
      </Link>
      <div className="min-w-0 flex-1 text-center">
        <p className="truncate text-[15px] font-semibold">{title}</p>
        {isCurrent ? (
          <p className="text-xs text-forest-ink">aktuell</p>
        ) : (
          <Link href={todayHref} className="text-xs text-muted underline underline-offset-2">
            zu heute
          </Link>
        )}
      </div>
      <Link href={nextHref} className={btn} aria-label="Weiter">
        <LinkPending>
          <ChevronRightIcon className="size-5" />
        </LinkPending>
      </Link>
    </div>
  );
}

export type SlotTone = "best" | "ok" | "partial" | "none" | "available" | "unavailable" | "open";

const TONES: Record<SlotTone, string> = {
  best: "bg-forest-ink",
  ok: "bg-gold",
  partial: "bg-forest/70",
  none: "bg-surface-2",
  available: "bg-forest-ink",
  unavailable: "bg-danger/45",
  open: "bg-surface-2",
};

/** Waagrechter Zeitbalken, ein Abschnitt pro Zeitraster-Kästchen */
export function SlotBar({
  slots,
  label,
  height = "h-3",
}: {
  slots: { tone: SlotTone; title?: string; opacity?: number }[];
  label: string;
  height?: string;
}) {
  return (
    <div role="img" aria-label={label} className={`flex w-full gap-px overflow-hidden rounded ${height}`}>
      {slots.map((s, i) => (
        <span
          key={i}
          title={s.title}
          className={`flex-1 ${TONES[s.tone]}`}
          style={s.opacity !== undefined ? { opacity: s.opacity } : undefined}
        />
      ))}
    </div>
  );
}

/** Stundenmarken unter einem Zeitbalken */
export function HourScale({ from, to }: { from: string; to: string }) {
  const start = Number(from.slice(0, 2)) + (from.slice(3) === "30" ? 0.5 : 0);
  const end = Number(to.slice(0, 2)) + (to.slice(3) === "30" ? 0.5 : 0);
  const marks: number[] = [];
  for (let h = Math.ceil(start); h <= end; h += 2) marks.push(h);
  return (
    <div aria-hidden="true" className="relative mt-1 h-4 text-[11px] text-muted">
      {marks.map((h) => (
        <span key={h} className="absolute -translate-x-1/2" style={{ left: `${((h - start) / (end - start)) * 100}%` }}>
          {h}
        </span>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { tone: SlotTone; label: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          <span className={`inline-block size-3 rounded-sm ${TONES[it.tone]}`} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** Kleine Markierung für Veranstaltungen und Trainings */
export function DayMarks({
  events,
  trainings,
}: {
  events: { title: string }[];
  trainings: { start: Date; withCoach: boolean }[];
}) {
  if (events.length === 0 && trainings.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {events.map((e, i) => (
        <span key={`e${i}`} className="rounded-full bg-gold/15 px-2 py-0.5 text-xs font-medium text-gold">
          {e.title}
        </span>
      ))}
      {trainings.map((t, i) => (
        <span key={`t${i}`} className="rounded-full bg-forest px-2 py-0.5 text-xs font-medium text-ink">
          Training
        </span>
      ))}
    </div>
  );
}

/** Farbe eines Zeitabschnitts in der Gruppenübersicht */
export function slotTone(s: CoverageSlot, min: number): { tone: SlotTone; opacity?: number; title: string } {
  const title = `${s.time}: ${s.schnalzer.length} Schnalzer${s.coach.length ? " + Coach" : ""}`;
  if (s.schnalzer.length >= min) return { tone: s.coach.length ? "best" : "ok", title };
  if (s.schnalzer.length === 0) return { tone: "none", title };
  return { tone: "partial", opacity: 0.35 + 0.65 * (s.schnalzer.length / min), title };
}
