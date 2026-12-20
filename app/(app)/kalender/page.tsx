import type { Metadata } from "next";
import Link from "next/link";
import {
  addMonths,
  DayMarks,
  HourScale,
  Legend,
  monthTitle,
  PeriodNav,
  SlotBar,
  ViewToggle,
  weekTitle,
  slotTone,
} from "@/components/calendar";
import { ChevronRightIcon } from "@/components/icons";
import { Badge, Card, PageHeader } from "@/components/ui";
import {
  dayCoverage,
  dayEntry,
  formatWindow,
  monthGrid,
  onDay,
  possibleWindows,
  weekDays,
} from "@/lib/availability";
import { getActiveMembers, getAvailabilityRows, getCalendarItems, getPlanningSettings } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { addDays, formatDay, mondayOf, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Kalender" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

export default async function KalenderPage({ searchParams }: PageProps<"/kalender">) {
  await requireMember();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = todayInVienna();
  const view = str("ansicht") === "monat" ? "monat" : "woche";
  const monday = DATE.test(str("woche")) ? mondayOf(str("woche")) : mondayOf(today);
  const month = MONTH.test(str("monat")) ? str("monat") : today.slice(0, 7);
  const days = view === "woche" ? weekDays(monday) : monthGrid(month);

  const [members, settings, rows, items] = await Promise.all([
    getActiveMembers(),
    getPlanningSettings(),
    getAvailabilityRows(days[0], days[days.length - 1]),
    getCalendarItems(days[0], days[days.length - 1]),
  ]);
  const { grid, minSchnalzer, durationMin } = settings;

  const perDay = days.map((date) => {
    const cov = dayCoverage(rows, members, date, grid);
    const blocked = onDay(items.events, date).length > 0;
    return {
      date,
      cov,
      windows: possibleWindows(cov, minSchnalzer, durationMin),
      open: members.filter((m) => dayEntry(rows, m.id, date).state === "open"),
      blocked,
    };
  });

  return (
    <>
      <PageHeader title="Kalender" subtitle="Wann kann die Gruppe?" />
      <div className="flex flex-col gap-4">
        <ViewToggle
          view={view}
          weekHref={`/kalender?woche=${view === "monat" ? (month === today.slice(0, 7) ? mondayOf(today) : mondayOf(`${month}-01`)) : monday}`}
          monthHref={`/kalender?ansicht=monat&monat=${view === "woche" ? monday.slice(0, 7) : month}`}
        />

        {view === "woche" ? (
          <>
            <PeriodNav
              title={weekTitle(monday)}
              prevHref={`/kalender?woche=${addDays(monday, -7)}`}
              nextHref={`/kalender?woche=${addDays(monday, 7)}`}
              todayHref="/kalender"
              isCurrent={monday === mondayOf(today)}
            />

            <WeekResponses members={members} perDay={perDay} />

            <ul className="flex flex-col gap-2">
              {perDay.map((d) => (
                <li key={d.date}>
                  <Link
                    href={`/kalender/${d.date}`}
                    className={`block rounded-[var(--radius-card)] border bg-surface p-3 hover:bg-surface-2 ${
                      d.date === today ? "border-forest-ink/60" : "border-line"
                    } ${d.date < today ? "opacity-60" : ""}`}
                  >
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-[15px] font-semibold">{formatDay(d.date, "EEEE, d. MMM").replace("Jan.", "Jän.")}</p>
                      {d.open.length > 0 ? <Badge tone="gold">{d.open.length} offen</Badge> : null}
                      <ChevronRightIcon className="size-5 text-muted" />
                    </div>
                    <DayMarks events={onDay(items.events, d.date)} trainings={onDay(items.trainings, d.date)} />
                    <div className="mt-2.5">
                      <SlotBar
                        slots={d.cov.map((s) => slotTone(s, minSchnalzer))}
                        label={`Verfügbarkeit der Gruppe am ${formatDay(d.date)}`}
                      />
                      <HourScale from={grid.from} to={grid.to} />
                    </div>
                    <p className="mt-1 text-sm">
                      {d.blocked ? (
                        <span className="text-muted">Veranstaltung – kein reguläres Training</span>
                      ) : d.windows.length === 0 ? (
                        <span className="text-muted">
                          Kein Zeitraum mit {minSchnalzer} Schnalzern für {durationMin} Min.
                        </span>
                      ) : (
                        d.windows.map((w, i) => (
                          <span key={i} className={`mr-3 inline-block ${w.withCoach ? "text-forest-ink" : "text-gold"}`}>
                            {formatWindow(w)} · {w.minSchnalzer === w.maxSchnalzer ? w.minSchnalzer : `${w.minSchnalzer}–${w.maxSchnalzer}`}{" "}
                            {w.withCoach ? "+ Coach" : "ohne Coach"}
                          </span>
                        ))
                      )}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <PeriodNav
              title={monthTitle(month)}
              prevHref={`/kalender?ansicht=monat&monat=${addMonths(month, -1)}`}
              nextHref={`/kalender?ansicht=monat&monat=${addMonths(month, 1)}`}
              todayHref="/kalender?ansicht=monat"
              isCurrent={month === today.slice(0, 7)}
            />
            <Card className="!p-2 sm:!p-3">
              <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
                {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
                  <span key={d} className="py-1">
                    {d}
                  </span>
                ))}
                {perDay.map((d) => {
                  const withCoach = d.windows.some((w) => w.withCoach);
                  const tone = d.blocked
                    ? "bg-gold/25 text-ink"
                    : withCoach
                      ? "bg-forest-ink text-bg"
                      : d.windows.length
                        ? "bg-gold text-bg"
                        : "bg-surface-2 text-muted";
                  return (
                    <Link
                      key={d.date}
                      href={`/kalender/${d.date}`}
                      className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-[15px] font-medium tabular-nums ${tone} ${
                        d.date.slice(0, 7) === month ? "" : "opacity-35"
                      } ${d.date === today ? "ring-2 ring-ink" : ""}`}
                    >
                      {Number(d.date.slice(8))}
                      {onDay(items.trainings, d.date).length ? (
                        <span className="absolute bottom-1 size-1.5 rounded-full bg-ink" />
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            </Card>
            <Legend
              items={[
                { tone: "best", label: `${minSchnalzer}+ Schnalzer mit Coach` },
                { tone: "ok", label: "nur ohne Coach" },
                { tone: "none", label: "zu wenige" },
              ]}
            />
          </>
        )}

        {view === "woche" ? (
          <Legend
            items={[
              { tone: "best", label: `${minSchnalzer}+ Schnalzer mit Coach` },
              { tone: "ok", label: `${minSchnalzer}+ ohne Coach` },
              { tone: "partial", label: "weniger" },
            ]}
          />
        ) : null}
        <p className="px-1 text-sm text-muted">
          Zeigt, wann genug Schnalzer für {durationMin} Minuten am Stück können. Konkrete Vorschläge und bestätigte
          Trainings findest du unter{" "}
          <Link href={view === "woche" ? `/trainings?woche=${monday}` : "/trainings"} className="text-forest-ink underline underline-offset-2">
            Trainings
          </Link>
          .
        </p>
      </div>
    </>
  );
}

function WeekResponses({
  members,
  perDay,
}: {
  members: { id: string; displayName: string }[];
  perDay: { open: { id: string }[] }[];
}) {
  // „Fehlt“ = in der ganzen Woche an keinem Tag etwas eingetragen
  const missing = members.filter((m) => perDay.every((d) => d.open.some((o) => o.id === m.id)));
  const entered = members.length - missing.length;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px]">
          <span className="font-semibold">
            {entered} von {members.length}
          </span>{" "}
          haben diese Woche eingetragen
        </p>
        {missing.length === 0 ? <Badge tone="green">alle</Badge> : null}
      </div>
      {missing.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {missing.map((m) => (
            <span key={m.id} className="rounded-full bg-gold/15 px-2.5 py-1 text-xs font-medium text-gold">
              {m.displayName}
            </span>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
