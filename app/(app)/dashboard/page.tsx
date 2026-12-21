import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertIcon, ChevronRightIcon } from "@/components/icons";
import { InstallHint } from "@/components/pwa/install-hint";
import { Avatar, Badge, Card } from "@/components/ui";
import { firstName, requireMember } from "@/lib/auth";
import {
  countTrainingsInSeason,
  getAvailabilityOverview,
  planningWeeks,
  type MemberAvailability,
  type PlanningWeek,
  type WeekStatus,
} from "@/lib/dashboard";
import { getAnnouncements, getNextTraining, getUpcomingEvents } from "@/lib/data";
import { listMembers } from "@/lib/members";
import { SuggestionLine } from "@/components/training";
import { sortForDisplay, type WeekPlan } from "@/lib/scheduling";
import { getWeekPlans } from "@/lib/scheduling/queries";
import { getActiveMembers } from "@/lib/availability/queries";
import { relativeDays, seasonDates, seasonStartYearFor, type IsoDate } from "@/lib/season";
import { addDays, formatDay, formatVienna, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard" };

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

function jaenner(s: string) {
  return s.replace("Januar", "Jänner").replace("Jan.", "Jän.");
}

function weekLabel(w: PlanningWeek, i: number) {
  const range = `${formatDay(w.monday, "d.")}–${jaenner(formatDay(addDays(w.monday, 6), "d. MMM"))}`;
  return { name: i === 0 ? "Diese Woche" : "Nächste Woche", range };
}

function hours(h: number) {
  const rounded = Math.round(h * 2) / 2;
  return `${rounded.toLocaleString("de-AT")} Std.`;
}

/** Kurzer Status einer Woche für ein Mitglied */
function WeekChip({ status }: { status: WeekStatus | undefined }) {
  if (!status?.entered) return <Badge tone="gold">fehlt</Badge>;
  if (status.availableHours > 0) return <Badge tone="green">{hours(status.availableHours)}</Badge>;
  return <Badge>keine Zeit</Badge>;
}

function Stat({ value, label, tone = "default" }: { value: ReactNode; label: string; tone?: "default" | "gold" }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <p className={`text-2xl font-semibold tabular-nums ${tone === "gold" ? "text-gold" : ""}`}>{value}</p>
      <p className="mt-0.5 text-xs leading-snug text-muted">{label}</p>
    </div>
  );
}

export default async function DashboardPage() {
  const me = await requireMember();
  const weeks = planningWeeks();
  const today = todayInVienna() as IsoDate;
  const season = seasonDates(seasonStartYearFor(today));

  const [nextTraining, events, announcements, overview, plans, activeMembers, members, trainingCount] = await Promise.all([
    getNextTraining(),
    getUpcomingEvents(1),
    getAnnouncements(),
    getAvailabilityOverview(weeks),
    getWeekPlans(weeks.map((w) => w.monday)),
    getActiveMembers(),
    me.isAdmin ? listMembers() : Promise.resolve([]),
    me.isAdmin ? countTrainingsInSeason(season.seasonStart, season.seasonEnd) : Promise.resolve(null),
  ]);

  const seasonRunning = today >= season.seasonStart;
  const seasonOver = today > season.seasonEnd;
  const nextEvent = events[0];
  const mine: MemberAvailability | undefined = overview.get(me.id);
  const totalSchnalzer = activeMembers.filter((m) => m.memberType === "schnalzer").length;
  // Empfohlene Termine der nächsten zwei Wochen, danach die übrigen
  const suggestions = plans.flatMap((p) => sortForDisplay(p.suggestions));
  const shown = [...suggestions.filter((s) => s.recommended), ...suggestions.filter((s) => !s.recommended)].slice(0, 3)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const missingWeeks = weeks.filter((_, i) => !mine?.weeks[i]?.entered).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="mb-1">
        <p className="text-[15px] text-muted">Servus, {firstName(me.displayName)}!</p>
        <h1 className="text-2xl font-semibold tracking-tight">Saison {season.label}</h1>
        <p className="mt-1 text-[15px] text-muted">
          {seasonOver
            ? "Die Saison ist vorbei. Bis zum nächsten Mal!"
            : seasonRunning
              ? `Noch ${daysBetween(today, season.preisschnalzen)} Tage bis zum Preisschnalzen`
              : `Saisonbeginn in ${daysBetween(today, season.seasonStart)} Tagen (${formatDay(season.seasonStart, "d. MMMM")})`}
        </p>
      </div>

      <InstallHint />

      {/* Eigene Verfügbarkeit: das Wichtigste, was jedes Mitglied tun muss */}
      <Link
        href="/verfuegbarkeit"
        className={`block rounded-[var(--radius-card)] border p-4 active:opacity-80 sm:p-5 ${
          missingWeeks > 0 ? "border-gold/50 bg-gold/10" : "border-forest bg-forest/25"
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {missingWeeks > 0 ? <AlertIcon className="size-5 text-gold" /> : null}
            <p className="font-semibold">
              {missingWeeks > 0 ? "Bitte Verfügbarkeit eintragen" : "Deine Verfügbarkeit"}
            </p>
          </div>
          <ChevronRightIcon className="size-5 shrink-0 text-muted" />
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {weeks.map((w, i) => {
            const label = weekLabel(w, i);
            return (
              <li key={w.monday} className="flex items-center justify-between gap-3 text-[15px]">
                <span>
                  {label.name} <span className="text-muted">· {label.range}</span>
                </span>
                <WeekChip status={mine?.weeks[i]} />
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm text-muted">
          {mine?.lastUpdated
            ? `Zuletzt geändert am ${jaenner(formatVienna(mine.lastUpdated, "d. MMMM 'um' HH:mm"))} Uhr`
            : "Nur eingetragene Zeiten zählen für die Terminfindung."}
        </p>
      </Link>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title="Nächstes Training">
          {nextTraining ? (
            <Link href={`/trainings/${nextTraining.id}`} className="block active:opacity-80">
              <p className="text-xl font-semibold">{jaenner(formatVienna(nextTraining.start, "EEEE, d. MMMM"))}</p>
              <p className="mt-1 text-[15px] text-muted">
                {formatVienna(nextTraining.start, "HH:mm")}–{formatVienna(nextTraining.end, "HH:mm")} Uhr
                {nextTraining.with_coach ? " · mit Coach" : " · ohne Coach"}
              </p>
            </Link>
          ) : (
            <p className="text-[15px] text-muted">Noch kein Training bestätigt.</p>
          )}
        </Card>

        <Card title="Nächste Veranstaltung">
          {nextEvent ? (
            <Link href={`/saison/${nextEvent.id}`} className="block">
              <p className="text-xl font-semibold text-gold">{nextEvent.title}</p>
              <p className="mt-1 text-[15px] text-muted">
                {jaenner(formatVienna(nextEvent.start, "EEEE, d. MMMM"))}
                {nextEvent.allDay ? "" : ` · ${formatVienna(nextEvent.start, "HH:mm")} Uhr`}
                {` · ${relativeDays(today, formatVienna(nextEvent.start, "yyyy-MM-dd"))}`}
              </p>
              {nextEvent.location ? <p className="text-sm text-muted">{nextEvent.location}</p> : null}
            </Link>
          ) : (
            <p className="text-[15px] text-muted">Keine Veranstaltung eingetragen.</p>
          )}
        </Card>
      </div>

      <Card
        title="Trainingsvorschläge"
        action={
          suggestions.length > 0 ? (
            <Link href="/trainings" className="text-sm font-medium text-forest-ink">
              {suggestions.length > 3 ? `Alle ${suggestions.length}` : "Öffnen"}
            </Link>
          ) : null
        }
      >
        {suggestions.length === 0 ? (
          <p className="text-[15px] text-muted">
            Für diese und nächste Woche geht noch kein Termin. Sobald genug Zeiten eingetragen sind, rechnet die App
            passende Termine aus.
          </p>
        ) : (
          <ul className="-my-3 flex flex-col divide-y divide-line">
            {shown.map((s) => (
              <SuggestionLine key={s.id} s={s} total={totalSchnalzer} />
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Mitteilungen"
        action={
          <Link href="/mitteilungen" className="text-sm text-forest-ink">
            Alle
          </Link>
        }
      >
        {announcements.length === 0 ? (
          <p className="text-[15px] text-muted">Keine Mitteilungen.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {announcements.map((a) => (
              <li key={a.id} className="py-3 first:pt-0 last:pb-0">
                <p className="font-medium">
                  {a.pinned ? <span className="mr-1.5 text-gold">●</span> : null}
                  {a.title}
                </p>
                {a.body ? <p className="mt-0.5 whitespace-pre-line text-[15px] text-muted">{a.body}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {me.isAdmin ? (
        <AdminOverview
          weeks={weeks}
          overview={overview}
          members={members}
          plans={plans}
          trainingCount={trainingCount}
          season={season}
          today={today}
        />
      ) : null}
    </div>
  );
}

function AdminOverview({
  weeks,
  overview,
  members,
  plans,
  trainingCount,
  season,
  today,
}: {
  weeks: PlanningWeek[];
  overview: Map<string, MemberAvailability>;
  members: Awaited<ReturnType<typeof listMembers>>;
  plans: WeekPlan[];
  trainingCount: Awaited<ReturnType<typeof countTrainingsInSeason>> | null;
  season: ReturnType<typeof seasonDates>;
  today: string;
}) {
  const active = members.filter((m) => m.active);
  const schnalzer = active.filter((m) => m.memberType === "schnalzer");
  const coaches = active.filter((m) => m.memberType === "coach");
  const enteredThisWeek = active.filter((m) => overview.get(m.id)?.weeks[0]?.entered).length;
  const missing = active.filter((m) => !overview.get(m.id)?.weeks.every((w) => w.entered));
  const perWeek = weeks.map((w) => plans.find((p) => p.monday === w.monday)?.suggestions ?? []);

  const seasonEvents = [
    { label: "Saisonbeginn", date: season.seasonStart },
    { label: "Silvesterschnalzen", date: season.silvester, time: "15:00 Uhr" },
    { label: "Gemeindeschnalzen", date: season.gemeindeschnalzen },
    { label: "Preisschnalzen", date: season.preisschnalzen },
  ];

  return (
    <>
      <div className="mt-4 flex items-center gap-2">
        <span className="h-px flex-1 bg-line" />
        <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Admin-Übersicht</h2>
        <span className="h-px flex-1 bg-line" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Stat value={`${enteredThisWeek}/${active.length}`} label="haben diese Woche eingetragen" />
        <Stat
          value={perWeek[0].length}
          label="mögliche Trainings diese Woche"
          tone={perWeek[0].length < 2 ? "gold" : "default"}
        />
        <Stat value={trainingCount?.confirmed ?? 0} label="Trainings in dieser Saison" />
      </div>

      <Card title="Coach">
        {coaches.length === 0 ? (
          <p className="text-[15px] text-muted">
            Kein Coach angelegt.{" "}
            <Link href="/mitglieder" className="text-forest-ink">
              Mitglieder verwalten
            </Link>
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {coaches.map((c) => (
              <li key={c.id}>
                <div className="flex items-center gap-3">
                  <Avatar name={c.displayName} size="sm" tone="coach" />
                  <p className="flex-1 truncate font-medium">{c.displayName}</p>
                </div>
                <ul className="mt-2 flex flex-col gap-1.5 pl-11">
                  {weeks.map((w, i) => (
                    <li key={w.monday} className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-muted">{weekLabel(w, i).name}</span>
                      <WeekChip status={overview.get(c.id)?.weeks[i]} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Mögliche Trainings">
        <ul className="flex flex-col gap-2 text-[15px]">
          {weeks.map((w, i) => {
            const list = perWeek[i];
            const withCoach = list.filter((s) => s.withCoach).length;
            return (
              <li key={w.monday} className="flex items-center justify-between gap-3">
                <span>
                  {weekLabel(w, i).name} <span className="text-muted">· {weekLabel(w, i).range}</span>
                </span>
                <span className="text-right font-medium tabular-nums">
                  {list.length === 0 ? (
                    <span className="text-gold">keine</span>
                  ) : (
                    <>
                      {list.length}
                      <span className="font-normal text-muted"> ({withCoach} mit Coach)</span>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card
        title={`Schnalzer (${schnalzer.length})`}
        action={
          <span className="grid grid-cols-2 gap-2 text-right text-[11px] uppercase tracking-wide text-muted">
            <span className="w-16">Diese</span>
            <span className="w-16">Nächste</span>
          </span>
        }
      >
        <ul className="-mx-4 divide-y divide-line sm:-mx-5">
          {schnalzer.map((m) => {
            const a = overview.get(m.id);
            return (
              <li key={m.id} className="flex min-h-12 items-center gap-3 px-4 py-1.5 sm:px-5">
                <Avatar name={m.displayName} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[15px]">{m.displayName}</span>
                <span className="grid shrink-0 grid-cols-2 gap-2">
                  {weeks.map((w, i) => (
                    <span key={w.monday} className="flex w-16 justify-end">
                      <WeekChip status={a?.weeks[i]} />
                    </span>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Fehlende Rückmeldungen">
        {missing.length === 0 ? (
          <p className="text-[15px] text-forest-ink">Alle haben für beide Wochen eingetragen.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-muted">Haben für mindestens eine der beiden Wochen noch nichts eingetragen:</p>
            <div className="flex flex-wrap gap-1.5">
              {missing.map((m) => (
                <span key={m.id} className="rounded-full bg-surface-2 px-3 py-1.5 text-sm">
                  {m.displayName}
                </span>
              ))}
            </div>
          </>
        )}
      </Card>

      <Card title={`Saison ${season.label}`}>
        <ul className="flex flex-col divide-y divide-line">
          {seasonEvents.map((e) => {
            const past = e.date < today;
            return (
              <li key={e.label} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                <span className={past ? "text-muted line-through" : "font-medium"}>{e.label}</span>
                <span className="text-right text-sm text-muted">
                  {jaenner(formatDay(e.date, "EEE, d. MMM"))}
                  {e.time ? ` · ${e.time}` : ""}
                </span>
              </li>
            );
          })}
        </ul>
        {trainingCount ? (
          <p className="mt-3 text-sm text-muted">
            {trainingCount.completed} abgeschlossen · {trainingCount.cancelled} abgesagt
          </p>
        ) : null}
      </Card>
    </>
  );
}
