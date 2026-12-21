import type { Metadata } from "next";
import Link from "next/link";
import { PeriodNav, weekTitle } from "@/components/calendar";
import { ChevronRightIcon } from "@/components/icons";
import { CoachBadge, dayLabel, ScoreDots, STATUS_LABEL, timeRange } from "@/components/training";
import { Badge, Card, PageHeader } from "@/components/ui";
import { getActiveMembers } from "@/lib/availability/queries";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { sortForDisplay, type Suggestion, type WeekPlan } from "@/lib/scheduling";
import { getSchedulingSettings, getTrainings, getWeekPlans, type TrainingRow } from "@/lib/scheduling/queries";
import { addDays, formatDay, formatVienna, mondayOf, nowMs, todayInVienna } from "@/lib/time";
import { ConfirmForm } from "./training-forms";

export const metadata: Metadata = { title: "Trainings" };

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default async function TrainingsPage({ searchParams }: PageProps<"/trainings">) {
  const me = await requireMember();
  const sp = await searchParams;
  const today = todayInVienna();
  const monday = typeof sp.woche === "string" && DATE.test(sp.woche) ? mondayOf(sp.woche) : mondayOf(today);
  const manager = canManageTrainings(me);

  const [[plan], members, settings, trainings] = await Promise.all([
    getWeekPlans([monday]),
    getActiveMembers(),
    getSchedulingSettings(),
    getTrainings(addDays(today, -21), addDays(today, 90)),
  ]);
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  const totalSchnalzer = members.filter((m) => m.memberType === "schnalzer").length;
  const now = nowMs();
  const upcoming = trainings.filter((t) => t.status === "confirmed" && t.end.getTime() > now);
  const past = trainings.filter((t) => t.end.getTime() <= now && t.status !== "cancelled").reverse();
  const cancelled = trainings.filter((t) => t.status === "cancelled" && t.end.getTime() > now);
  const suggestions = sortForDisplay(plan.suggestions);
  const recommended = suggestions.filter((s) => s.recommended);
  const others = suggestions.filter((s) => !s.recommended);

  return (
    <>
      <PageHeader title="Trainings" subtitle="Geplante Trainings und Vorschläge" />
      <div className="flex flex-col gap-4">
        <Card title="Geplant">
          {upcoming.length === 0 ? (
            <p className="text-[15px] text-muted">
              Noch kein Training geplant.{manager ? " Bestätige unten einen Vorschlag." : ""}
            </p>
          ) : (
            <ul className="-my-1 flex flex-col divide-y divide-line">
              {upcoming.map((t) => (
                <TrainingLine key={t.id} t={t} now={now} />
              ))}
            </ul>
          )}
          {cancelled.length > 0 ? (
            <ul className="mt-3 flex flex-col divide-y divide-line border-t border-line pt-2">
              {cancelled.map((t) => (
                <TrainingLine key={t.id} t={t} now={now} />
              ))}
            </ul>
          ) : null}
        </Card>

        <h2 className="mt-2 px-1 text-lg font-semibold">Vorschläge</h2>
        <PeriodNav
          title={weekTitle(monday)}
          prevHref={`/trainings?woche=${addDays(monday, -7)}`}
          nextHref={`/trainings?woche=${addDays(monday, 7)}`}
          todayHref="/trainings"
          isCurrent={monday === mondayOf(today)}
        />

        <WeekSummary plan={plan} minSchnalzer={settings.minSchnalzer} durationMin={settings.durationMin} />

        {recommended.length > 0 ? (
          <section className="flex flex-col gap-3">
            <h3 className="px-1 text-sm font-semibold uppercase tracking-wide text-forest-ink">
              Empfohlen ({recommended.length})
            </h3>
            {recommended.map((s) => (
              <SuggestionCard key={s.id} s={s} names={names} total={totalSchnalzer} manager={manager} />
            ))}
          </section>
        ) : null}

        {others.length > 0 ? (
          <section className="flex flex-col gap-3">
            <h3 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">
              Weitere Möglichkeiten ({others.length})
            </h3>
            {others.map((s) => (
              <SuggestionCard key={s.id} s={s} names={names} total={totalSchnalzer} manager={manager} />
            ))}
          </section>
        ) : null}

        <p className="px-1 text-sm text-muted">
          Vorschläge rechnet die App laufend aus den eingetragenen Zeiten aus: {settings.durationMin} Minuten am Stück, mindestens{" "}
          {settings.minSchnalzer} Schnalzer, mit Coach bevorzugt. Ohne Coach nur, wenn in der Woche kein Termin mit Coach geht.
          {manager ? "" : " Bestätigen können Coach und Admins."}
        </p>

        <Card
            title="Zuletzt"
            action={
              <Link href="/trainings/historie" className="text-sm text-forest-ink">
                Historie
              </Link>
            }
          >
            {past.length === 0 ? (
              <p className="text-[15px] text-muted">Noch keine vergangenen Trainings.</p>
            ) : (
              <ul className="-my-1 flex flex-col divide-y divide-line">
                {past.slice(0, 6).map((t) => (
                  <TrainingLine key={t.id} t={t} now={now} highlightOpen={manager} />
                ))}
              </ul>
            )}
          </Card>
      </div>
    </>
  );
}

function TrainingLine({ t, now, highlightOpen = false }: { t: TrainingRow; now: number; highlightOpen?: boolean }) {
  const needsClosing = highlightOpen && t.status === "confirmed" && t.end.getTime() <= now;
  return (
    <li>
      <Link href={`/trainings/${t.id}`} className="flex items-center justify-between gap-3 py-3">
        <div className={`min-w-0 ${t.status === "cancelled" ? "opacity-60" : ""}`}>
          <p className={`font-medium ${t.status === "cancelled" ? "line-through" : ""}`}>{dayLabel(t.start)}</p>
          <p className="text-sm text-muted">
            {timeRange(t.start, t.end)} Uhr{t.status === "cancelled" && t.cancelReason ? ` · ${t.cancelReason}` : ""}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          {t.status === "cancelled" ? (
            <Badge tone="danger">abgesagt</Badge>
          ) : needsClosing ? (
            <Badge tone="gold">Anwesenheit</Badge>
          ) : t.status === "completed" ? (
            <Badge>{STATUS_LABEL.completed}</Badge>
          ) : (
            <CoachBadge withCoach={t.withCoach} />
          )}
          <ChevronRightIcon className="size-5 text-muted" />
        </span>
      </Link>
    </li>
  );
}

function WeekSummary({ plan, minSchnalzer, durationMin }: { plan: WeekPlan; minSchnalzer: number; durationMin: number }) {
  const total = plan.suggestions.length;
  const events = plan.eventDays.map((d) => formatDay(d, "EEE d.M.")).join(", ");
  let text: string;
  if (plan.coachRule === "with-coach") {
    text =
      total > 0
        ? `${total} ${total === 1 ? "Termin" : "Termine"} mit Coach möglich.`
        : "Keine weiteren Termine mit Coach möglich.";
  } else if (plan.coachRule === "without-coach") {
    text = `Kein Termin mit Coach möglich. Deshalb ${total === 1 ? "ein Vorschlag" : `${total} Vorschläge`} ohne Coach.`;
  } else {
    text = `Kein Zeitraum, in dem ${minSchnalzer} Schnalzer ${durationMin} Minuten am Stück können.`;
  }
  const tone = plan.coachRule === "with-coach" ? "border-forest bg-forest/25" : "border-gold/40 bg-gold/10";
  return (
    <div className={`rounded-[var(--radius-card)] border p-4 text-[15px] ${tone}`}>
      <p className="font-medium">{text}</p>
      {plan.confirmedCount > 0 ? (
        <p className="mt-1 text-sm text-muted">
          {plan.confirmedCount} {plan.confirmedCount === 1 ? "Training" : "Trainings"} in dieser Woche schon geplant.
        </p>
      ) : null}
      {plan.coachRule === "none" ? (
        <p className="mt-1 text-sm text-muted">
          Vielleicht haben noch nicht alle eingetragen?{" "}
          <Link href={`/kalender?woche=${plan.monday}`} className="text-forest-ink underline underline-offset-2">
            Kalender ansehen
          </Link>
        </p>
      ) : null}
      {events ? <p className="mt-1 text-sm text-muted">Veranstaltung ({events}): an dem Tag kein Training.</p> : null}
    </div>
  );
}

function SuggestionCard({
  s,
  names,
  total,
  manager,
}: {
  s: Suggestion;
  names: Map<string, string>;
  total: number;
  manager: boolean;
}) {
  const name = (id: string) => names.get(id) ?? "?";
  const flexible = s.startTimes.length > 1;
  return (
    <article
      id={`v-${s.id}`}
      className={`scroll-mt-20 rounded-[var(--radius-card)] border bg-surface p-4 ${s.recommended ? "border-forest-ink/50" : "border-line"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{dayLabel(s.start)}</p>
          <p className="text-2xl font-semibold tabular-nums tracking-tight">{timeRange(s.start, s.end)} Uhr</p>
          {flexible ? (
            <p className="text-sm text-muted">
              möglich zwischen {formatVienna(s.windowStart, "HH:mm")} und {formatVienna(s.windowEnd, "HH:mm")} Uhr
            </p>
          ) : null}
        </div>
        <ScoreDots score={s.score} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
            s.schnalzer.length === total ? "bg-forest text-ink" : "bg-surface-2 text-ink"
          }`}
        >
          {s.schnalzer.length}/{total} Schnalzer
        </span>
        <CoachBadge withCoach={s.withCoach} />
      </div>

      <details className="group mt-3">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-medium text-forest-ink">
          <ChevronRightIcon className="size-4 transition-transform group-open:rotate-90" />
          Wer kann?
        </summary>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {s.coach.map((id) => (
            <span key={id} className="rounded-full bg-forest px-2.5 py-1 text-xs font-medium">
              {name(id)} · Coach
            </span>
          ))}
          {s.schnalzer.map((id) => (
            <span key={id} className="rounded-full bg-surface-2 px-2.5 py-1 text-xs">
              {name(id)}
            </span>
          ))}
        </div>
        {s.missing.length > 0 ? (
          <p className="mt-2 text-sm text-muted">
            Kann nicht: <span className="text-gold">{s.missing.map(name).join(", ")}</span>
          </p>
        ) : null}
      </details>

      {manager ? (
        <details className="mt-1 border-t border-line pt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center rounded-xl bg-forest text-[15px] font-semibold text-ink [details[open]>&]:bg-surface-2">
            Bestätigen …
          </summary>
          <div className="mt-3">
            <ConfirmForm date={s.date} startTimes={s.startTimes} defaultTime={formatVienna(s.start, "HH:mm")} />
          </div>
        </details>
      ) : null}
    </article>
  );
}
