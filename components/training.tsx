import Link from "next/link";
import { ChevronRightIcon } from "./icons";
import { Badge } from "./ui";
import { jaenner } from "./calendar";
import { scoreLabel, type Suggestion } from "@/lib/scheduling";
import { formatVienna, mondayOf } from "@/lib/time";

/** Gemeinsame Bausteine für Trainings und Vorschläge */

export function timeRange(start: Date, end: Date) {
  const e = formatVienna(end, "HH:mm");
  return `${formatVienna(start, "HH:mm")}–${e === "00:00" ? "24:00" : e}`;
}

export function dayLabel(d: Date, pattern = "EEEE, d. MMMM") {
  return jaenner(formatVienna(d, pattern));
}

/** Bewertung als fünf Punkte plus Wort */
export function ScoreDots({ score }: { score: number }) {
  const filled = Math.max(1, Math.round(score / 20));
  return (
    <span className="inline-flex items-center gap-1.5" title={`Bewertung ${score} von 100`}>
      <span aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className={`size-2 rounded-full ${i < filled ? "bg-forest-ink" : "bg-line"}`} />
        ))}
      </span>
      <span className="text-xs text-muted">
        {scoreLabel(score)}
        <span className="sr-only"> ({score} von 100)</span>
      </span>
    </span>
  );
}

export function CoachBadge({ withCoach }: { withCoach: boolean }) {
  return withCoach ? <Badge tone="green">mit Coach</Badge> : <Badge tone="gold">ohne Coach</Badge>;
}

/** Kompakte Zeile für Dashboard-Listen */
export function SuggestionLine({ s, total }: { s: Suggestion; total: number }) {
  return (
    <li>
      <Link href={`/trainings?woche=${mondayOf(s.date)}#v-${s.id}`} className="flex items-center justify-between gap-3 py-3">
        <div className="min-w-0">
          <p className="font-medium">
            {dayLabel(s.start)}
            {s.recommended ? <span className="ml-2 text-xs font-semibold uppercase tracking-wide text-forest-ink">Empfohlen</span> : null}
          </p>
          <p className="text-sm text-muted">
            {timeRange(s.start, s.end)} Uhr · {s.schnalzer.length}/{total} Schnalzer
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <CoachBadge withCoach={s.withCoach} />
          <ChevronRightIcon className="size-5 text-muted" />
        </span>
      </Link>
    </li>
  );
}

export const STATUS_LABEL = {
  confirmed: "geplant",
  completed: "abgeschlossen",
  cancelled: "abgesagt",
} as const;
