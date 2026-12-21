import type { Metadata } from "next";
import Link from "next/link";
import { SeasonTabs } from "@/components/season-tabs";
import { Card, Notice, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { computeSeasonStats, currentSeasonId, decimal, percent, seasonOf, type SeasonStats } from "@/lib/stats";
import { getAllMembers, getSeasons, getTrainingHistory } from "@/lib/stats/queries";
import { formatVienna, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Statistik" };

export default async function StatistikPage({ searchParams }: PageProps<"/statistik">) {
  await requireMember();
  const sp = await searchParams;
  const [seasons, { trainings, attendance }, members] = await Promise.all([getSeasons(), getTrainingHistory(), getAllMembers()]);
  const today = todayInVienna();
  const now = new Date();
  const day = (d: Date) => formatVienna(d, "yyyy-MM-dd");

  const active = seasons.find((s) => s.id === sp.saison) ?? seasons.find((s) => s.id === currentSeasonId(seasons, today)) ?? null;

  const statsBySeason = new Map<string, SeasonStats>();
  for (const s of seasons) {
    const list = trainings.filter((t) => seasonOf(t, seasons, day) === s.id);
    const ids = new Set(list.map((t) => t.id));
    statsBySeason.set(s.id, computeSeasonStats(list, attendance.filter((a) => ids.has(a.trainingId)), members, now));
  }
  const stats = active ? statsBySeason.get(active.id)! : null;
  const comparison = seasons.filter((s) => {
    const st = statsBySeason.get(s.id)!;
    return st.completed + st.cancelled + st.planned + st.open > 0;
  });

  return (
    <>
      <PageHeader
        title="Statistik"
        subtitle={active ? `Saison ${active.label}` : undefined}
        action={
          <Link
            href={active ? `/trainings/historie?saison=${active.id}` : "/trainings/historie"}
            className="inline-flex min-h-10 items-center text-[15px] text-forest-ink"
          >
            Historie
          </Link>
        }
      />
      <div className="flex flex-col gap-4">
        <SeasonTabs seasons={seasons} active={active?.id ?? null} hrefFor={(id) => `/statistik?saison=${id}`} />

        {!stats ? (
          <Card>
            <p className="text-[15px] text-muted">Noch keine Saison angelegt.</p>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile label="Trainings" value={String(stats.completed)} note={stats.completed ? `${decimal(stats.hours)} Stunden` : "noch keines abgeschlossen"} />
              <Tile
                label="Ø Beteiligung"
                value={percent(stats.avgRate)}
                note={stats.avgSchnalzer !== null ? `Ø ${decimal(stats.avgSchnalzer)} Schnalzer` : "keine Anwesenheit erfasst"}
              />
              <Tile
                label="Mit Coach"
                value={String(stats.withCoach)}
                note={`${stats.withoutCoach} ohne Coach`}
              />
              <Tile label="Abgesagt" value={String(stats.cancelled)} note={stats.planned ? `${stats.planned} noch geplant` : " "} />
            </div>

            {stats.open > 0 ? (
              <Notice>
                {stats.open === 1 ? "Ein vergangenes Training ist" : `${stats.open} vergangene Trainings sind`} noch nicht abgeschlossen. Coach
                oder Admin tragen die Anwesenheit in der{" "}
                <Link href={`/trainings/historie?saison=${active!.id}`} className="text-forest-ink underline underline-offset-2">
                  Historie
                </Link>{" "}
                ein.
              </Notice>
            ) : null}

            <Card title="Teilnahmen pro Mitglied">
              {stats.withAttendance === 0 ? (
                <p className="text-[15px] text-muted">
                  Sobald nach einem Training die Anwesenheit eingetragen ist, steht hier, wer wie oft dabei war.
                </p>
              ) : (
                <>
                  <ul className="flex flex-col gap-2.5">
                    {stats.members.map((m) => (
                      <li
                        key={m.id}
                        title={`${m.displayName}: bei ${m.present} von ${m.recorded} Trainings da (${percent(m.rate)})`}
                      >
                        <div className="flex items-baseline justify-between gap-3 text-[15px]">
                          <span className="truncate">
                            {m.displayName}
                            {m.memberType === "coach" ? <span className="text-muted"> · Coach</span> : null}
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <span className="font-semibold">{m.present}</span>
                            <span className="text-muted">
                              {" "}
                              / {m.recorded} · {percent(m.rate)}
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                          <div
                            className="h-full rounded-full bg-forest-ink"
                            style={{ width: `${Math.round((m.rate ?? 0) * 100)}%` }}
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 text-sm text-muted">
                    Gezählt werden abgeschlossene Trainings mit eingetragener Anwesenheit ({stats.withAttendance}).
                  </p>
                </>
              )}
            </Card>
          </>
        )}

        {comparison.length > 1 ? (
          <Card title="Saisonvergleich">
            <div className="-mx-1">
              <table className="w-full text-[15px] tabular-nums">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-muted">
                    <th className="px-1 pb-2 font-medium">Saison</th>
                    <th className="px-1 pb-2 text-right font-medium">Trainings</th>
                    <th className="px-1 pb-2 text-right font-medium" title="mit Coach">Coach</th>
                    <th className="px-1 pb-2 text-right font-medium">Absagen</th>
                    <th className="px-1 pb-2 text-right font-medium" title="durchschnittliche Beteiligung">Ø</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {comparison.map((s) => {
                    const st = statsBySeason.get(s.id)!;
                    return (
                      <tr key={s.id} className={s.id === active?.id ? "font-semibold" : ""}>
                        <td className="px-1 py-2">
                          <Link href={`/statistik?saison=${s.id}`} className="text-forest-ink">
                            {s.label}
                          </Link>
                        </td>
                        <td className="px-1 py-2 text-right">{st.completed}</td>
                        <td className="px-1 py-2 text-right">{st.withCoach}</td>
                        <td className="px-1 py-2 text-right">{st.cancelled}</td>
                        <td className="px-1 py-2 text-right">{percent(st.avgRate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-line bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
      <p className="mt-0.5 text-sm text-muted">{note}</p>
    </div>
  );
}
