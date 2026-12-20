import type { Metadata } from "next";
import Link from "next/link";
import { EventListItem } from "@/components/event";
import { Card, Notice, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getSeasonsWithEvents } from "@/lib/data";
import { seasonDates, seasonPhase, seasonStartYearFor, type EventType, type IsoDate } from "@/lib/season";
import { formatDay, todayInVienna } from "@/lib/time";
import { CreateSeasonForm } from "./event-forms";

export const metadata: Metadata = { title: "Saison" };

const HINWEISE: Record<string, string> = {
  geloescht: "Gaudischnalzen gelöscht.",
};

type Season = Awaited<ReturnType<typeof getSeasonsWithEvents>>[number];

function toItems(s: Season) {
  return s.events.map((e) => ({
    id: e.id,
    type: e.type as EventType,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: e.all_day,
    location: e.location,
  }));
}

function PhaseLine({ s, today }: { s: Season; today: string }) {
  const p = seasonPhase(s, today);
  if (p.kind === "before")
    return (
      <p className="text-[15px]">
        Beginnt {p.daysToStart === 1 ? "morgen" : `in ${p.daysToStart} Tagen`}, am {formatDay(s.starts_on, "d. MMMM")}.
      </p>
    );
  if (p.kind === "over") return <p className="text-[15px] text-muted">Vorbei. Die Saison endete am {formatDay(s.ends_on, "d. MMMM yyyy")}.</p>;
  return (
    <div>
      <p className="text-[15px]">
        Tag {p.day} von {p.totalDays} · {p.daysToEnd === 0 ? "heute ist Preisschnalzen!" : `noch ${p.daysToEnd} Tage bis zum Preisschnalzen`}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={1} aria-valuemax={p.totalDays} aria-valuenow={p.day}>
        <div className="h-full rounded-full bg-forest-ink" style={{ width: `${Math.round((p.day / p.totalDays) * 100)}%` }} />
      </div>
    </div>
  );
}

export default async function SaisonPage({ searchParams }: PageProps<"/saison">) {
  const me = await requireMember();
  const sp = await searchParams;
  const today = todayInVienna();
  const seasons = await getSeasonsWithEvents();
  const currentYear = seasonStartYearFor(today as IsoDate);
  const current = seasons.find((s) => s.start_year === currentYear);
  const nextYear = currentYear + 1;
  const hasNext = seasons.some((s) => s.start_year === nextYear);
  const others = seasons.filter((s) => s.start_year !== currentYear);
  const preview = [1, 2, 3].map((i) => seasonDates(currentYear + i));

  return (
    <>
      <PageHeader
        title="Saison"
        subtitle="Vom 26. Dezember bis zum Preisschnalzen"
        action={
          me.isAdmin ? (
            <Link
              href="/saison/neu"
              className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-forest px-4 text-[15px] font-semibold text-ink"
            >
              + Gaudi
            </Link>
          ) : null
        }
      />

      <div className="flex flex-col gap-4">
        {typeof sp.hinweis === "string" && HINWEISE[sp.hinweis] ? <Notice>{HINWEISE[sp.hinweis]}</Notice> : null}

        {current ? (
          <Card title={`Saison ${current.label}`}>
            <PhaseLine s={current} today={today} />
            {current.events.length === 0 ? (
              <p className="mt-3 text-[15px] text-muted">Keine Termine.</p>
            ) : (
              <ul className="mt-2 flex flex-col divide-y divide-line">
                {toItems(current).map((e) => (
                  <EventListItem key={e.id} e={e} today={today} />
                ))}
              </ul>
            )}
            <p className="mt-3 text-sm text-muted">An Tagen mit Veranstaltung schlägt die App kein Training vor.</p>
          </Card>
        ) : (
          <Card title={`Saison ${seasonDates(currentYear).label}`}>
            <p className="mb-3 text-[15px] text-muted">
              Diese Saison ist noch nicht angelegt.
              {me.isAdmin ? " Beim Anlegen werden Silvester-, Gemeinde- und Preisschnalzen automatisch eingetragen." : " Ein Admin kann sie anlegen."}
            </p>
            {me.isAdmin ? <CreateSeasonForm startYear={currentYear} label={seasonDates(currentYear).label} /> : null}
          </Card>
        )}

        {me.isAdmin && current && !hasNext ? (
          <Card title={`Nächste Saison ${seasonDates(nextYear).label}`}>
            <p className="mb-3 text-[15px] text-muted">
              Gemeindeschnalzen {formatDay(seasonDates(nextYear).gemeindeschnalzen, "d. MMMM yyyy")}, Preisschnalzen{" "}
              {formatDay(seasonDates(nextYear).preisschnalzen, "d. MMMM yyyy")}. Schon jetzt anlegen, z. B. für ein frühes Gaudischnalzen.
            </p>
            <CreateSeasonForm startYear={nextYear} label={seasonDates(nextYear).label} />
          </Card>
        ) : null}

        {others.map((s) => (
          <details key={s.id} className="group rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-semibold uppercase tracking-wide text-muted">Saison {s.label}</span>
                <span className="block text-sm text-muted">
                  {formatDay(s.starts_on, "d. MMM yyyy")} bis {formatDay(s.ends_on, "d. MMM yyyy")} · {s.events.length} Termine
                </span>
              </span>
              <span className="text-muted transition-transform group-open:rotate-90">›</span>
            </summary>
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {toItems(s).map((e) => (
                <EventListItem key={e.id} e={e} today={today} />
              ))}
            </ul>
          </details>
        ))}

        <Card title="Vorschau kommende Saisonen">
          <p className="mb-3 text-sm text-muted">Automatisch berechnet: Faschingssonntag ist 49 Tage vor Ostern.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px]">
              <thead className="text-sm text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Saison</th>
                  <th className="py-2 pr-4 font-medium">Gemeinde</th>
                  <th className="py-2 font-medium">Preis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((p) => (
                  <tr key={p.label}>
                    <td className="py-2.5 pr-4 font-medium">{p.label}</td>
                    <td className="py-2.5 pr-4">{formatDay(p.gemeindeschnalzen, "d. MMM yyyy")}</td>
                    <td className="py-2.5">{formatDay(p.preisschnalzen, "d. MMM yyyy")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
