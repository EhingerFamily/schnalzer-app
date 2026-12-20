import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { eventDate, eventDay, eventTime } from "@/components/event";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getConfirmedTrainingsBetween, getEvent } from "@/lib/data";
import { calculatedEventDay, EVENT_TYPES, relativeDays } from "@/lib/season";
import { addDays, formatDay, formatVienna, todayInVienna, viennaToUtc } from "@/lib/time";
import { DeleteEventForm, EventForm } from "../event-forms";

export const metadata: Metadata = { title: "Veranstaltung" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function VeranstaltungPage({ params, searchParams }: PageProps<"/saison/[id]">) {
  const me = await requireMember();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const event = await getEvent(id);
  if (!event) notFound();

  const today = todayInVienna();
  const day = eventDay(event);
  const trainings = await getConfirmedTrainingsBetween(viennaToUtc(day, "00:00"), viennaToUtc(addDays(day, 1), "00:00"));
  const info = EVENT_TYPES[event.type];
  const calculated = event.season.startYear ? calculatedEventDay(event.season.startYear, event.type) : null;
  const moved = calculated !== null && calculated !== day;
  const past = day < today;

  return (
    <>
      <PageHeader title={event.title} subtitle={`Saison ${event.season.label}`} back={{ href: "/saison", label: "Saison" }} />
      <div className="flex flex-col gap-4">
        {sp.hinweis === "angelegt" ? <Notice>Gaudischnalzen angelegt. Es steht jetzt für alle im Kalender.</Notice> : null}

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[17px] font-semibold">{eventDate(event)}</p>
              <p className="text-2xl font-semibold tabular-nums tracking-tight">{eventTime(event)}</p>
              <p className="mt-1 text-[15px] text-muted">{event.location ?? "Ort noch offen"}</p>
            </div>
            <span className="shrink-0 whitespace-nowrap">
              <Badge tone={past ? "default" : "gold"}>{past ? "vorbei" : relativeDays(today, day)}</Badge>
            </span>
          </div>
          {event.notes ? <p className="mt-3 whitespace-pre-line text-[15px]">{event.notes}</p> : null}
          <p className="mt-3 text-sm text-muted">
            {info.rule}
            {moved ? ` Berechnet wäre ${formatDay(calculated, "EEEE, d. MMMM")}.` : ""}
          </p>
        </Card>

        {trainings.length > 0 ? (
          <Notice>
            An diesem Tag ist schon ein Training geplant (
            {trainings.map((t, i) => (
              <span key={t.id}>
                {i > 0 ? ", " : ""}
                <Link href={`/trainings/${t.id}`} className="font-semibold underline">
                  {formatVienna(t.start, "HH:mm")} Uhr
                </Link>
              </span>
            ))}
            ). An Veranstaltungstagen ist normalerweise kein Training.
          </Notice>
        ) : (
          <p className="px-1 text-sm text-muted">An diesem Tag schlägt die App kein Training vor.</p>
        )}

        <Link
          href={`/kalender/${day}`}
          className="inline-flex min-h-12 items-center justify-center rounded-xl bg-surface-2 px-5 text-[15px] font-semibold text-ink"
        >
          Wer kann an dem Tag?
        </Link>

        {me.isAdmin ? (
          <>
            <Card title="Bearbeiten">
              <EventForm
                values={{
                  id: event.id,
                  type: event.type,
                  title: event.title,
                  date: day,
                  allDay: event.allDay,
                  start: event.allDay ? "" : formatVienna(event.start, "HH:mm"),
                  end: event.allDay ? "" : formatVienna(event.end, "HH:mm"),
                  location: event.location ?? "",
                  notes: event.notes ?? "",
                }}
                calculatedHint={calculated ? `Automatisch berechnet: ${formatDay(calculated, "EEE, d. MMMM yyyy")}` : undefined}
              />
            </Card>
            {event.type === "gaudi" ? <DeleteEventForm id={event.id} /> : null}
          </>
        ) : null}
      </div>
    </>
  );
}
