import Link from "next/link";
import { ChevronRightIcon } from "./icons";
import { EVENT_TYPES, relativeDays, type EventType } from "@/lib/season";
import { formatVienna } from "@/lib/time";

export interface EventLike {
  id: string;
  type: EventType;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
}

function jaenner(s: string) {
  return s.replace("Januar", "Jänner").replace("Jan.", "Jän.");
}

/** Kalendertag (Wiener Zeit) einer Veranstaltung als "YYYY-MM-DD" */
export function eventDay(e: { start: Date }): string {
  return formatVienna(e.start, "yyyy-MM-dd");
}

/** „Sonntag, 24. Jänner 2027“ */
export function eventDate(e: { start: Date }, pattern = "EEEE, d. MMMM yyyy"): string {
  return jaenner(formatVienna(e.start, pattern));
}

/** „ganztägig“ oder „15:00–16:00 Uhr“ */
export function eventTime(e: { start: Date; end: Date; allDay: boolean }): string {
  return e.allDay ? "ganztägig" : `${formatVienna(e.start, "HH:mm")}–${formatVienna(e.end, "HH:mm")} Uhr`;
}

/** Datum groß wie ein Kalenderblatt */
function DateBlock({ e, muted }: { e: EventLike; muted?: boolean }) {
  return (
    <span
      className={`flex size-14 shrink-0 flex-col items-center justify-center rounded-xl ${muted ? "bg-surface-2 text-muted" : "bg-gold/15 text-gold"}`}
    >
      <span className="text-xl font-semibold leading-none tabular-nums">{formatVienna(e.start, "d")}</span>
      <span className="mt-1 text-[11px] font-medium uppercase leading-none">{jaenner(formatVienna(e.start, "MMM"))}</span>
    </span>
  );
}

/** Eine Zeile in der Terminliste, tippbar */
export function EventListItem({ e, today }: { e: EventLike; today: string }) {
  const day = eventDay(e);
  const past = day < today;
  return (
    <li>
      <Link href={`/saison/${e.id}`} className="flex min-h-16 items-center gap-3 py-2.5">
        <DateBlock e={e} muted={past} />
        <span className="min-w-0 flex-1">
          <span className={`block text-[17px] font-semibold leading-snug ${past ? "text-muted" : ""}`}>{e.title}</span>
          <span className="block text-sm text-muted">
            {eventDate(e, "EEEE")} · {eventTime(e)}
          </span>
          <span className="block truncate text-sm">
            <span className={`font-medium ${past ? "text-muted" : day === today ? "text-forest-ink" : "text-gold"}`}>
              {past ? "vorbei" : relativeDays(today, day)}
            </span>
            {e.location ? <span className="text-muted"> · {e.location}</span> : null}
          </span>
        </span>
        <ChevronRightIcon className="size-5 shrink-0 text-muted" />
      </Link>
    </li>
  );
}

export function eventTypeLabel(type: EventType): string {
  return EVENT_TYPES[type]?.short ?? type;
}
