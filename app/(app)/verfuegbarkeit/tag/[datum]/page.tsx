import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DayMarks } from "@/components/calendar";
import { dayEntry, eveningStarts, gridLoss, onDay, weekDays, windowsToSlots } from "@/lib/availability";
import { getActiveMembers, getAvailabilityRows, getCalendarItems, getPlanningSettings } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { addDays, formatDay, mondayOf } from "@/lib/time";
import { DayEditor } from "./day-editor";

export const metadata: Metadata = { title: "Tag eintragen" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function TagPage({ params, searchParams }: PageProps<"/verfuegbarkeit/tag/[datum]">) {
  const me = await requireMember();
  const { datum } = await params;
  const sp = await searchParams;
  if (!DATE.test(datum) || Number.isNaN(Date.parse(datum))) notFound();

  const fuer = typeof sp.fuer === "string" ? sp.fuer : "";
  let forId = me.id;
  let forName: string | null = null;
  if (me.isAdmin && fuer && fuer !== me.id) {
    const target = (await getActiveMembers()).find((m) => m.id === fuer);
    if (target) {
      forId = target.id;
      forName = target.displayName;
    }
  }

  const monday = mondayOf(datum);
  const [rows, settings, items] = await Promise.all([
    getAvailabilityRows(datum, datum, forId),
    getPlanningSettings(),
    getCalendarItems(datum, datum),
  ]);
  const entry = dayEntry(rows, forId, datum);
  const back = `/verfuegbarkeit?woche=${monday}${forId === me.id ? "" : `&fuer=${forId}`}`;

  const dayLink = (date: string) => ({
    date,
    href: `/verfuegbarkeit/tag/${date}${forId === me.id ? "" : `?fuer=${forId}`}`,
    label: formatDay(date, "EEEEEE d."),
    title: formatDay(date, "EEEE, d. MMMM"),
  });
  const saved = typeof sp.gespeichert === "string" && DATE.test(sp.gespeichert) ? sp.gespeichert : null;

  return (
    <DayEditor
      key={`${forId}-${datum}`}
      date={datum}
      profileId={forId}
      title={formatDay(datum, "EEEE, d. MMMM")}
      subtitle={forName ? `für ${forName}` : "Wann kannst du an diesem Tag?"}
      backHref={back}
      prev={dayLink(addDays(datum, -1))}
      next={dayLink(addDays(datum, 1))}
      savedDay={saved ? formatDay(saved, "EEEE, d. MMMM") : null}
      grid={settings.grid}
      eveningStarts={eveningStarts(settings.grid, settings.durationMin)}
      initialState={entry.state}
      initialSlots={windowsToSlots(datum, entry.windows, settings.grid)}
      loss={gridLoss(datum, entry.windows, settings.grid)}
      weekDays={weekDays(monday).map((d) => ({ date: d, label: formatDay(d, "EEEEEE").replace(".", "") }))}
    >
      <DayMarks events={onDay(items.events, datum)} trainings={onDay(items.trainings, datum)} />
    </DayEditor>
  );
}
