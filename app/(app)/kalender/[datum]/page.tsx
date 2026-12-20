import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DayMarks, HourScale, Legend, SlotBar, slotTone, type SlotTone } from "@/components/calendar";
import { eventTime } from "@/components/event";
import { ChevronRightIcon } from "@/components/icons";
import { Avatar, Card, PageHeader } from "@/components/ui";
import { dayCoverage, dayEntry, formatWindow, gridSlots, onDay, possibleWindows } from "@/lib/availability";
import { getActiveMembers, getAvailabilityRows, getCalendarItems, getPlanningSettings } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { addDays, formatDay, mondayOf, viennaToUtc } from "@/lib/time";

export const metadata: Metadata = { title: "Tagesübersicht" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function KalenderTagPage({ params }: PageProps<"/kalender/[datum]">) {
  const me = await requireMember();
  const { datum } = await params;
  if (!DATE.test(datum) || Number.isNaN(Date.parse(datum))) notFound();

  const [members, settings, rows, items] = await Promise.all([
    getActiveMembers(),
    getPlanningSettings(),
    getAvailabilityRows(datum, datum),
    getCalendarItems(datum, datum),
  ]);
  const { grid, minSchnalzer, durationMin } = settings;
  const cov = dayCoverage(rows, members, datum, grid);
  const windows = possibleWindows(cov, minSchnalzer, durationMin);
  const slots = gridSlots(grid);
  const events = onDay(items.events, datum);
  const schnalzerCount = members.filter((m) => m.memberType === "schnalzer").length;

  return (
    <>
      <PageHeader
        title={formatDay(datum, "EEEE, d. MMMM")}
        subtitle="Wer kann wann?"
        back={{ href: `/kalender?woche=${mondayOf(datum)}`, label: "Kalender" }}
        action={
          <div className="flex gap-2">
            <Link
              href={`/kalender/${addDays(datum, -1)}`}
              aria-label="Vortag"
              className="inline-flex size-11 items-center justify-center rounded-xl bg-surface-2 text-lg"
            >
              ‹
            </Link>
            <Link
              href={`/kalender/${addDays(datum, 1)}`}
              aria-label="Nächster Tag"
              className="inline-flex size-11 items-center justify-center rounded-xl bg-surface-2 text-lg"
            >
              ›
            </Link>
          </div>
        }
      />
      <div className="flex flex-col gap-4">
        <DayMarks events={[]} trainings={onDay(items.trainings, datum)} />
        {events.map((e) => (
          <Link
            key={e.id}
            href={`/saison/${e.id}`}
            className="flex min-h-14 items-center justify-between gap-3 rounded-[var(--radius-card)] border border-gold/40 bg-gold/10 px-4 py-3"
          >
            <span>
              <span className="block text-[17px] font-semibold text-gold">{e.title}</span>
              <span className="block text-sm text-muted">{eventTime(e)}</span>
            </span>
            <ChevronRightIcon className="size-5 shrink-0 text-muted" />
          </Link>
        ))}

        <Card title={`Mögliche Zeiten (${durationMin} Min., ab ${minSchnalzer} Schnalzern)`}>
          {events.length > 0 ? (
            <p className="mb-2 text-sm text-gold">An Veranstaltungstagen wird kein reguläres Training geplant.</p>
          ) : null}
          {windows.length === 0 ? (
            <p className="text-[15px] text-muted">An diesem Tag gibt es keinen solchen Zeitraum.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {windows.map((w, i) => (
                <li key={i} className="flex items-center justify-between gap-3">
                  <span className="text-[17px] font-semibold tabular-nums">{formatWindow(w)}</span>
                  <span className={`text-sm ${w.withCoach ? "text-forest-ink" : "text-gold"}`}>
                    {w.minSchnalzer === w.maxSchnalzer ? w.minSchnalzer : `${w.minSchnalzer}–${w.maxSchnalzer}`} von {schnalzerCount} ·{" "}
                    {w.withCoach ? "mit Coach" : "ohne Coach"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Gruppe">
          <div className="mb-1 flex items-center gap-3">
            <span className="w-28 shrink-0 text-sm font-medium sm:w-40">Anzahl</span>
            <div className="min-w-0 flex-1">
              <SlotBar slots={cov.map((s) => slotTone(s, minSchnalzer))} label="Anzahl verfügbarer Schnalzer" height="h-5" />
            </div>
          </div>
          <div className="mb-3 flex gap-3">
            <span className="w-28 shrink-0 sm:w-40" />
            <div className="min-w-0 flex-1">
              <HourScale from={grid.from} to={grid.to} />
            </div>
          </div>
          <ul className="flex flex-col gap-2.5">
            {members.map((m) => {
              const entry = dayEntry(rows, m.id, datum);
              const tones = slots.map((slot) => {
                const s = viennaToUtc(datum, slot).getTime();
                const e = s + grid.stepMin * 60_000;
                const free = entry.windows.some((w) => w.start.getTime() <= s && w.end.getTime() >= e);
                // Außerhalb der eingetragenen Fenster: grau; rot nur bei ausdrücklicher Absage
                const tone: SlotTone = free ? "available" : entry.state === "unavailable" ? "unavailable" : "open";
                return { tone };
              });
              const text =
                entry.state === "open"
                  ? "nicht eingetragen"
                  : entry.state === "unavailable"
                    ? "nicht verfügbar"
                    : entry.windows.map(formatWindow).join(", ");
              return (
                <li key={m.id} className="flex items-center gap-3">
                  <span className="flex w-28 shrink-0 items-center gap-2 sm:w-40">
                    <Avatar name={m.displayName} size="sm" tone={m.memberType === "coach" ? "coach" : "default"} />
                    <span className="min-w-0">
                      <span className={`block truncate text-sm font-medium ${m.id === me.id ? "text-forest-ink" : ""}`}>
                        {m.displayName.split(" ")[0]}
                      </span>
                      <span className={`block truncate text-[11px] ${entry.state === "open" ? "text-gold" : "text-muted"}`}>
                        {m.memberType === "coach" ? "Coach · " : ""}
                        {text}
                      </span>
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <SlotBar slots={tones} label={`${m.displayName}: ${text}`} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-4">
            <Legend
              items={[
                { tone: "available", label: "verfügbar" },
                { tone: "unavailable", label: "nicht verfügbar" },
                { tone: "open", label: "nicht eingetragen" },
              ]}
            />
          </div>
        </Card>

        <Link
          href={`/verfuegbarkeit/tag/${datum}`}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-forest px-5 text-[15px] font-semibold text-ink"
        >
          Meine Zeiten für diesen Tag ändern
        </Link>
      </div>
    </>
  );
}
