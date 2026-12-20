import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DayMarks } from "@/components/calendar";
import { PageHeader } from "@/components/ui";
import { dayEntry, onDay, weekDays, windowsToSlots } from "@/lib/availability";
import { getActiveMembers, getAvailabilityRows, getCalendarItems, getPlanningSettings } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { formatDay, mondayOf } from "@/lib/time";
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

  return (
    <>
      <PageHeader
        title={formatDay(datum, "EEEE, d. MMMM")}
        subtitle={forName ? `für ${forName}` : "Wann kannst du an diesem Tag?"}
        back={{ href: back, label: "Woche" }}
      />
      <div className="-mt-3 mb-4">
        <DayMarks events={onDay(items.events, datum)} trainings={onDay(items.trainings, datum)} />
      </div>
      <DayEditor
        date={datum}
        profileId={forId}
        grid={settings.grid}
        initialState={entry.state}
        initialSlots={windowsToSlots(datum, entry.windows, settings.grid)}
        hasPartialSlots={entry.windows.length > 0 && windowsToSlots(datum, entry.windows, settings.grid).length * settings.grid.stepMin * 60_000 < entry.windows.reduce((s, w) => s + w.end.getTime() - w.start.getTime(), 0)}
        weekDays={weekDays(monday).map((d) => ({ date: d, label: formatDay(d, "EEEEEE").replace(".", "") }))}
      />
    </>
  );
}
