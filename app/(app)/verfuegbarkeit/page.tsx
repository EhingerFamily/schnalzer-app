import type { Metadata } from "next";
import Link from "next/link";
import { addMonths, DayMarks, Legend, monthTitle, PeriodNav, ViewToggle, weekTitle } from "@/components/calendar";
import { ChevronRightIcon } from "@/components/icons";
import { Card, Notice, PageHeader } from "@/components/ui";
import { dayEntry, formatWindow, monthGrid, onDay, weekDays, type DayEntry } from "@/lib/availability";
import { getActiveMembers, getAvailabilityRows, getCalendarItems, type CalendarItems } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { addDays, formatDay, formatVienna, mondayOf, todayInVienna } from "@/lib/time";
import { CopyWeekForm } from "./copy-week-form";

export const metadata: Metadata = { title: "Verfügbarkeit" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

function lastUpdatedText(d: Date | null) {
  if (!d) return "Noch nichts eingetragen";
  return `Zuletzt aktualisiert: ${formatVienna(d, "EEE, d. MMM, HH:mm").replace("Jan.", "Jän.")} Uhr`;
}

function StateLine({ entry }: { entry: DayEntry }) {
  if (entry.state === "open") return <span className="text-[15px] text-gold">Nicht eingetragen</span>;
  if (entry.state === "unavailable") return <span className="text-[15px] text-danger">Nicht verfügbar</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {entry.windows.map((w, i) => (
        <span key={i} className="rounded-lg bg-forest px-2 py-0.5 text-[15px] font-medium tabular-nums text-ink">
          {formatWindow(w)}
        </span>
      ))}
    </span>
  );
}

export default async function VerfuegbarkeitPage({ searchParams }: PageProps<"/verfuegbarkeit">) {
  const me = await requireMember();
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const today = todayInVienna();

  // Admins können für andere Mitglieder eintragen
  const members = await getActiveMembers();
  const forId = me.isAdmin && members.some((m) => m.id === str("fuer")) ? str("fuer") : me.id;
  const target = members.find((m) => m.id === forId);
  const isSelf = forId === me.id;

  const view = str("ansicht") === "monat" ? "monat" : "woche";
  const monday = DATE.test(str("woche")) ? mondayOf(str("woche")) : mondayOf(today);
  const month = MONTH.test(str("monat")) ? str("monat") : (DATE.test(str("woche")) ? str("woche") : today).slice(0, 7);

  const href = (params: Record<string, string>) => {
    const q = new URLSearchParams(params);
    if (!isSelf) q.set("fuer", forId);
    const s = q.toString();
    return s ? `/verfuegbarkeit?${s}` : "/verfuegbarkeit";
  };
  const dayHref = (date: string) => `/verfuegbarkeit/tag/${date}${isSelf ? "" : `?fuer=${forId}`}`;
  const sub = (path: string) => `/verfuegbarkeit/${path}${isSelf ? "" : `?fuer=${forId}`}`;

  const days = view === "woche" ? weekDays(monday) : monthGrid(month);
  const [rows, items] = await Promise.all([
    getAvailabilityRows(days[0], days[days.length - 1], forId),
    getCalendarItems(days[0], days[days.length - 1]),
  ]);

  return (
    <>
      <PageHeader
        title={isSelf ? "Meine Verfügbarkeit" : `Verfügbarkeit: ${target?.displayName ?? ""}`}
        subtitle={lastUpdatedText(target?.availabilityUpdatedAt ?? null)}
      />

      <div className="flex flex-col gap-4">
        {str("gespeichert") ? (
          <p role="status" className="rounded-xl bg-forest/40 px-4 py-3 text-[15px] font-medium">
            Gespeichert ✓
          </p>
        ) : null}
        {!isSelf ? (
          <Notice>
            Du trägst als Admin für <strong>{target?.displayName}</strong> ein.{" "}
            <Link href="/verfuegbarkeit" className="underline underline-offset-2">
              Zurück zu meiner Verfügbarkeit
            </Link>
          </Notice>
        ) : null}

        <ViewToggle
          view={view}
          weekHref={href({ woche: view === "monat" ? (month === today.slice(0, 7) ? mondayOf(today) : mondayOf(`${month}-01`)) : monday })}
          monthHref={href({ ansicht: "monat", monat: view === "woche" ? monday.slice(0, 7) : month })}
        />

        {view === "woche" ? (
          <WeekView monday={monday} today={today} rows={rows} items={items} forId={forId} href={href} dayHref={dayHref} />
        ) : (
          <MonthView month={month} today={today} days={days} rows={rows} items={items} forId={forId} href={href} dayHref={dayHref} />
        )}

        <p className="px-1 text-sm text-muted">Nicht eingetragene Zeit zählt als nicht verfügbar. Tippe einen Tag an, um ihn zu ändern.</p>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <ActionLink href={sub("regeln")} title="Regelmäßige Zeiten" text="z. B. jeden Dienstag 18–21 Uhr" />
          <ActionLink href={sub("abwesenheit")} title="Abwesenheit eintragen" text="Urlaub, Dienstreise, krank" />
        </div>

        {view === "woche" ? (
          <Card title="Diese Woche kopieren">
            <CopyWeekForm monday={monday} profileId={forId} />
          </Card>
        ) : null}

        {me.isAdmin ? (
          <Card title="Für andere eintragen">
            <p className="mb-3 text-sm text-muted">Als Admin kannst du für Mitglieder ohne Handy eintragen.</p>
            <div className="flex flex-wrap gap-2">
              {members
                .filter((m) => m.id !== me.id)
                .map((m) => (
                  <Link
                    key={m.id}
                    href={`/verfuegbarkeit?fuer=${m.id}`}
                    className={`rounded-full px-3 py-1.5 text-sm ${m.id === forId ? "bg-forest text-ink" : "bg-surface-2 text-muted hover:text-ink"}`}
                  >
                    {m.displayName}
                  </Link>
                ))}
            </div>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function ActionLink({ href, title, text }: { href: string; title: string; text: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-16 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 hover:bg-surface-2"
    >
      <span>
        <span className="block text-[15px] font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ChevronRightIcon className="size-5 shrink-0 text-muted" />
    </Link>
  );
}

interface ViewProps {
  today: string;
  rows: Awaited<ReturnType<typeof getAvailabilityRows>>;
  items: CalendarItems;
  forId: string;
  href: (p: Record<string, string>) => string;
  dayHref: (d: string) => string;
}

function WeekView({ monday, today, rows, items, forId, href, dayHref }: ViewProps & { monday: string }) {
  return (
    <>
      <PeriodNav
        title={weekTitle(monday)}
        prevHref={href({ woche: addDays(monday, -7) })}
        nextHref={href({ woche: addDays(monday, 7) })}
        todayHref={href({})}
        isCurrent={monday === mondayOf(today)}
      />
      <ul className="flex flex-col gap-2">
        {weekDays(monday).map((date) => {
          const entry = dayEntry(rows, forId, date);
          const past = date < today;
          return (
            <li key={date}>
              <Link
                href={dayHref(date)}
                className={`flex min-h-16 items-center gap-3 rounded-[var(--radius-card)] border bg-surface px-3 py-2.5 hover:bg-surface-2 ${
                  date === today ? "border-forest-ink/60" : "border-line"
                } ${past ? "opacity-60" : ""}`}
              >
                <span className="w-11 shrink-0 text-center">
                  <span className="block text-xs uppercase text-muted">{formatDay(date, "EEE").replace(".", "")}</span>
                  <span className="block text-xl font-semibold tabular-nums">{formatDay(date, "d")}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <StateLine entry={entry} />
                  <DayMarks events={onDay(items.events, date)} trainings={onDay(items.trainings, date)} />
                </span>
                {entry.fromRule ? (
                  <span className="shrink-0 text-xs text-muted" title="aus regelmäßigen Zeiten">
                    ↻
                  </span>
                ) : null}
                <ChevronRightIcon className="size-5 shrink-0 text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function MonthView({ month, today, days, rows, items, forId, href, dayHref }: ViewProps & { month: string; days: string[] }) {
  return (
    <>
      <PeriodNav
        title={monthTitle(month)}
        prevHref={href({ ansicht: "monat", monat: addMonths(month, -1) })}
        nextHref={href({ ansicht: "monat", monat: addMonths(month, 1) })}
        todayHref={href({ ansicht: "monat" })}
        isCurrent={month === today.slice(0, 7)}
      />
      <Card className="!p-2 sm:!p-3">
        <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
          {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
            <span key={d} className="py-1">
              {d}
            </span>
          ))}
          {days.map((date) => {
            const entry = dayEntry(rows, forId, date);
            const inMonth = date.slice(0, 7) === month;
            const tone =
              entry.state === "available"
                ? "bg-forest text-ink"
                : entry.state === "unavailable"
                  ? "bg-danger/20 text-ink"
                  : "bg-surface-2 text-muted";
            const hasEvent = onDay(items.events, date).length > 0;
            const hasTraining = onDay(items.trainings, date).length > 0;
            return (
              <Link
                key={date}
                href={dayHref(date)}
                aria-label={`${formatDay(date)}: ${entry.state === "available" ? "verfügbar" : entry.state === "unavailable" ? "nicht verfügbar" : "nicht eingetragen"}`}
                className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-[15px] font-medium tabular-nums ${tone} ${
                  inMonth ? "" : "opacity-35"
                } ${date === today ? "ring-2 ring-forest-ink" : ""}`}
              >
                {Number(date.slice(8))}
                <span className="absolute bottom-1 flex gap-0.5">
                  {hasEvent ? <span className="size-1.5 rounded-full bg-gold" /> : null}
                  {hasTraining ? <span className="size-1.5 rounded-full bg-ink" /> : null}
                </span>
              </Link>
            );
          })}
        </div>
      </Card>
      <Legend
        items={[
          { tone: "available", label: "verfügbar" },
          { tone: "unavailable", label: "nicht verfügbar" },
          { tone: "open", label: "nicht eingetragen" },
          { tone: "ok", label: "Veranstaltung" },
        ]}
      />
    </>
  );
}
