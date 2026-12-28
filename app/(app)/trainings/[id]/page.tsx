import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AddToCalendar } from "@/components/add-to-calendar";
import { CoachBadge, dayLabel, STATUS_LABEL, timeRange } from "@/components/training";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { getAppUrl } from "@/lib/app-url";
import { getActiveMembers, getAvailabilityRows } from "@/lib/availability/queries";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { googleCalendarUrl, icsPath, outlookAppUrl } from "@/lib/calendar";
import { evaluateTraining } from "@/lib/scheduling";
import { getTraining } from "@/lib/scheduling/queries";
import { defaultAttendance } from "@/lib/stats";
import { getAllMembers, getAttendance } from "@/lib/stats/queries";
import { addDays, formatVienna, mondayOf, nowMs } from "@/lib/time";
import { AttendanceForm, CancelTrainingForm, EditTrainingForm, ReopenTrainingForm } from "../training-forms";

export const metadata: Metadata = { title: "Training" };

const UUID = /^[0-9a-f-]{36}$/i;

const HINWEISE: Record<string, string> = {
  bestaetigt: "Training bestätigt. Es steht jetzt für alle im Kalender.",
  abgesagt: "Training abgesagt.",
  geplant: "Absage zurückgenommen, das Training ist wieder geplant.",
  abgeschlossen: "Anwesenheit gespeichert, Training abgeschlossen.",
};

export default async function TrainingPage({ params, searchParams }: PageProps<"/trainings/[id]">) {
  const me = await requireMember();
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const training = await getTraining(id);
  if (!training) notFound();

  const date = formatVienna(training.start, "yyyy-MM-dd");
  const durationMin = Math.round((training.end.getTime() - training.start.getTime()) / 60_000);
  const [members, rows, attendance, allMembers] = await Promise.all([
    getActiveMembers(),
    getAvailabilityRows(date, addDays(date, 1)),
    getAttendance(training.id),
    getAllMembers(),
  ]);
  const check = evaluateTraining(training.start, durationMin, members, rows);
  const schnalzer = members.filter((m) => m.memberType === "schnalzer");
  const coaches = members.filter((m) => m.memberType === "coach");
  const manager = canManageTrainings(me);
  const calendarEntry = { ...training, url: `${await getAppUrl()}/trainings/${training.id}` };
  const started = training.start.getTime() <= nowMs();

  // Anwesenheit: aktive Mitglieder plus alle, die schon erfasst wurden
  const recordedIds = new Set(attendance.map((a) => a.profileId));
  const attendanceMembers = allMembers.filter((m) => m.active || recordedIds.has(m.id));
  const presentIds = new Set(attendance.filter((a) => a.present).map((a) => a.profileId));
  const presentSchnalzer = attendanceMembers.filter((m) => m.memberType === "schnalzer" && presentIds.has(m.id));
  const presentCoach = attendanceMembers.some((m) => m.memberType === "coach" && presentIds.has(m.id));
  const canRecord = manager && started && training.status !== "cancelled";
  const formMembers = attendanceMembers.map((m) => ({ id: m.id, displayName: m.displayName, isCoach: m.memberType === "coach" }));
  const initial = defaultAttendance(
    formMembers.map((m) => m.id),
    attendance,
    [...check.schnalzer, ...check.coach],
  );

  return (
    <>
      <PageHeader title="Training" back={{ href: `/trainings?woche=${mondayOf(date)}`, label: "Trainings" }} />
      <div className="flex flex-col gap-4">
        {typeof sp.hinweis === "string" && HINWEISE[sp.hinweis] ? <Notice>{HINWEISE[sp.hinweis]}</Notice> : null}

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div className={training.status === "cancelled" ? "opacity-70" : ""}>
              <p className="text-[17px] font-semibold">{dayLabel(training.start)}</p>
              <p className={`text-3xl font-semibold tabular-nums tracking-tight ${training.status === "cancelled" ? "line-through" : ""}`}>
                {timeRange(training.start, training.end)} Uhr
              </p>
              <p className="mt-1 text-sm text-muted">
                {durationMin} Minuten{training.location ? ` · ${training.location}` : ""}
              </p>
            </div>
            {training.status === "confirmed" ? (
              <CoachBadge withCoach={training.withCoach} />
            ) : (
              <Badge tone={training.status === "cancelled" ? "danger" : "default"}>{STATUS_LABEL[training.status]}</Badge>
            )}
          </div>
          {training.status === "cancelled" && training.cancelReason ? (
            <p className="mt-3 text-[15px]">
              <span className="text-muted">Grund: </span>
              {training.cancelReason}
            </p>
          ) : null}
          {training.notes ? <p className="mt-3 whitespace-pre-line text-[15px]">{training.notes}</p> : null}
        </Card>

        {training.status === "confirmed" && !started ? (
          <Card title="In meinen Kalender">
            <AddToCalendar
              google={googleCalendarUrl(calendarEntry)}
              outlookApp={outlookAppUrl(calendarEntry)}
              ics={icsPath(training.id)}
            />
          </Card>
        ) : null}

        {attendance.length > 0 ? (
          <Card
            title={`Anwesend: ${presentSchnalzer.length} Schnalzer${presentCoach ? " + Coach" : ", ohne Coach"}`}
          >
            <ul className="flex flex-col gap-1.5 text-[15px]">
              {attendanceMembers
                .filter((m) => recordedIds.has(m.id))
                .map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3">
                    <span className={presentIds.has(m.id) ? "" : "text-muted"}>
                      {m.displayName}
                      {m.memberType === "coach" ? <span className="text-muted"> · Coach</span> : null}
                    </span>
                    {presentIds.has(m.id) ? (
                      <span className="text-sm text-forest-ink">da</span>
                    ) : (
                      <span className="text-sm text-gold">nicht da</span>
                    )}
                  </li>
                ))}
            </ul>
          </Card>
        ) : null}

        {attendance.length === 0 ? (
        <Card title={`Laut Verfügbarkeit: ${check.schnalzer.length} von ${schnalzer.length} Schnalzern`}>
          <ul className="flex flex-col gap-1.5 text-[15px]">
            {[...coaches, ...schnalzer].map((m) => {
              const ok = check.schnalzer.includes(m.id) || check.coach.includes(m.id);
              return (
                <li key={m.id} className="flex items-center justify-between gap-3">
                  <span className={ok ? "" : "text-muted"}>
                    {m.displayName}
                    {m.memberType === "coach" ? <span className="text-muted"> · Coach</span> : null}
                  </span>
                  {ok ? <span className="text-sm text-forest-ink">kann</span> : <span className="text-sm text-gold">kann nicht</span>}
                </li>
              );
            })}
          </ul>
          {training.status !== "cancelled" ? (
            <p className="mt-3 text-sm text-muted">
              {started
                ? "Die tatsächliche Anwesenheit ist noch nicht eingetragen."
                : "Nach dem Training tragen Coach oder Admin ein, wer wirklich da war."}
            </p>
          ) : null}
        </Card>
        ) : null}

        {canRecord && training.status === "confirmed" ? (
          <Card title="Wer war da?">
            <AttendanceForm id={training.id} members={formMembers} initial={initial} completes />
          </Card>
        ) : null}

        {canRecord && training.status === "completed" ? (
          <details className="group rounded-[var(--radius-card)] border border-line bg-surface p-4 sm:p-5">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between text-sm font-semibold uppercase tracking-wide text-muted">
              {attendance.length > 0 ? "Anwesenheit ändern" : "Anwesenheit nachtragen"}
              <span className="text-forest-ink group-open:rotate-90">›</span>
            </summary>
            <div className="mt-3">
              <AttendanceForm id={training.id} members={formMembers} initial={initial} completes={false} />
            </div>
          </details>
        ) : null}

        {manager && training.status === "confirmed" ? (
          <>
            <Card title="Ändern">
              <EditTrainingForm
                id={training.id}
                date={date}
                time={formatVienna(training.start, "HH:mm")}
                duration={durationMin}
                notes={training.notes ?? ""}
              />
            </Card>
            <Card title="Absagen">
              <CancelTrainingForm id={training.id} />
            </Card>
          </>
        ) : null}

        {manager && training.status === "cancelled" && !started ? (
          <Card>
            <ReopenTrainingForm id={training.id} />
          </Card>
        ) : null}
      </div>
    </>
  );
}
