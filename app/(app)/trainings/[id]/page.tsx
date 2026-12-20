import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CoachBadge, dayLabel, STATUS_LABEL, timeRange } from "@/components/training";
import { Badge, Card, Notice, PageHeader } from "@/components/ui";
import { getActiveMembers, getAvailabilityRows } from "@/lib/availability/queries";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { evaluateTraining } from "@/lib/scheduling";
import { getTraining } from "@/lib/scheduling/queries";
import { addDays, formatVienna, mondayOf, nowMs } from "@/lib/time";
import { CancelTrainingForm, EditTrainingForm, SimpleTrainingAction } from "../training-forms";

export const metadata: Metadata = { title: "Training" };

const UUID = /^[0-9a-f-]{36}$/i;

const HINWEISE: Record<string, string> = {
  bestaetigt: "Training bestätigt. Es steht jetzt für alle im Kalender.",
  abgesagt: "Training abgesagt.",
  geplant: "Absage zurückgenommen, das Training ist wieder geplant.",
  abgeschlossen: "Training abgeschlossen.",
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
  const [members, rows] = await Promise.all([getActiveMembers(), getAvailabilityRows(date, addDays(date, 1))]);
  const check = evaluateTraining(training.start, durationMin, members, rows);
  const schnalzer = members.filter((m) => m.memberType === "schnalzer");
  const coaches = members.filter((m) => m.memberType === "coach");
  const manager = canManageTrainings(me);
  const started = training.start.getTime() <= nowMs();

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
          <p className="mt-3 text-sm text-muted">Die tatsächliche Anwesenheit wird später in der Trainingshistorie erfasst.</p>
        </Card>

        {manager && training.status === "confirmed" ? (
          <>
            {started ? (
              <Card title="Abschließen">
                <SimpleTrainingAction id={training.id} kind="complete" />
              </Card>
            ) : null}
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
            <SimpleTrainingAction id={training.id} kind="reopen" />
          </Card>
        ) : null}
      </div>
    </>
  );
}
