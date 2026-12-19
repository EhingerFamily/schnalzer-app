import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui";
import { ChevronRightIcon } from "@/components/icons";
import { getCurrentMember } from "@/lib/auth";
import { getAnnouncements, getNextTraining, getUpcomingEvents } from "@/lib/data";
import { seasonDates, seasonStartYearFor, type IsoDate } from "@/lib/season";
import { formatDay, formatVienna, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard" };

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export default async function DashboardPage() {
  const [member, nextTraining, events, announcements] = await Promise.all([
    getCurrentMember(),
    getNextTraining(),
    getUpcomingEvents(1),
    getAnnouncements(),
  ]);

  const today = todayInVienna() as IsoDate;
  const season = seasonDates(seasonStartYearFor(today));
  const seasonRunning = today >= season.seasonStart;
  const nextEvent = events[0];
  const firstName = member?.displayName.split(" ")[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="mb-1">
        <p className="text-[15px] text-muted">Servus{firstName ? `, ${firstName}` : ""}!</p>
        <h1 className="text-2xl font-semibold tracking-tight">Saison {season.label}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {seasonRunning
            ? `Noch ${daysBetween(today, season.preisschnalzen)} Tage bis zum Preisschnalzen`
            : `Saisonbeginn in ${daysBetween(today, season.seasonStart)} Tagen (${formatDay(season.seasonStart, "d. MMMM")})`}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Nächstes Training">
          {nextTraining ? (
            <>
              <p className="text-xl font-semibold">{formatVienna(nextTraining.start, "EEEE, d. MMMM")}</p>
              <p className="mt-1 text-[15px] text-muted">
                {formatVienna(nextTraining.start, "HH:mm")}–{formatVienna(nextTraining.end, "HH:mm")} Uhr
                {nextTraining.with_coach ? " · mit Coach" : " · ohne Coach"}
              </p>
            </>
          ) : (
            <p className="text-[15px] text-muted">Noch kein Training bestätigt.</p>
          )}
        </Card>

        <Card title="Nächste Veranstaltung">
          {nextEvent ? (
            <>
              <p className="text-xl font-semibold text-gold">{nextEvent.title}</p>
              <p className="mt-1 text-[15px] text-muted">
                {formatVienna(nextEvent.start, "EEEE, d. MMMM").replace("Januar", "Jänner")}
                {nextEvent.allDay ? "" : ` · ${formatVienna(nextEvent.start, "HH:mm")} Uhr`}
              </p>
            </>
          ) : (
            <p className="text-[15px] text-muted">Keine Veranstaltung eingetragen.</p>
          )}
        </Card>
      </div>

      <Link
        href="/verfuegbarkeit"
        className="flex items-center justify-between rounded-[var(--radius-card)] border border-forest bg-forest/30 p-4 sm:p-5"
      >
        <div>
          <p className="font-semibold">Verfügbarkeit eintragen</p>
          <p className="text-sm text-muted">Nur eingetragene Zeiten zählen für die Terminfindung.</p>
        </div>
        <ChevronRightIcon className="size-5 shrink-0 text-forest-ink" />
      </Link>

      <Card title="Mitteilungen">
        {announcements.length === 0 ? (
          <p className="text-[15px] text-muted">Keine Mitteilungen.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {announcements.map((a) => (
              <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                <p className="font-medium">{a.title}</p>
                {a.body ? <p className="mt-0.5 text-[15px] text-muted">{a.body}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
