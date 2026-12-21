import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon } from "@/components/icons";
import { SeasonTabs } from "@/components/season-tabs";
import { dayLabel, timeRange } from "@/components/training";
import { Badge, Card, PageHeader } from "@/components/ui";
import { canManageTrainings, requireMember } from "@/lib/auth";
import { coachPresent, currentSeasonId, seasonOf } from "@/lib/stats";
import { getAllMembers, getSeasons, getTrainingHistory } from "@/lib/stats/queries";
import { formatVienna, nowMs, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Trainingshistorie" };

export default async function HistoriePage({ searchParams }: PageProps<"/trainings/historie">) {
  const me = await requireMember();
  const sp = await searchParams;
  const [seasons, { trainings, attendance }, members] = await Promise.all([getSeasons(), getTrainingHistory(), getAllMembers()]);
  const today = todayInVienna();
  const now = nowMs();
  const day = (d: Date) => formatVienna(d, "yyyy-MM-dd");

  // Standard: die laufende (oder gleich beginnende) Saison
  const active = seasons.find((s) => s.id === sp.saison) ?? seasons.find((s) => s.id === currentSeasonId(seasons, today)) ?? null;

  const coachIds = new Set(members.filter((m) => m.memberType === "coach").map((m) => m.id));
  const schnalzerIds = new Set(members.filter((m) => m.memberType === "schnalzer").map((m) => m.id));
  const past = trainings.filter(
    (t) => (active ? seasonOf(t, seasons, day) === active.id : true) && (t.status !== "confirmed" || t.end.getTime() <= now),
  );
  const manager = canManageTrainings(me);

  // Nach Monat gruppieren
  const months = new Map<string, typeof past>();
  for (const t of past) {
    const key = formatVienna(t.start, "yyyy-MM");
    months.set(key, [...(months.get(key) ?? []), t]);
  }

  return (
    <>
      <PageHeader
        title="Trainingshistorie"
        subtitle={active ? `Saison ${active.label}` : undefined}
        back={{ href: "/trainings", label: "Trainings" }}
        action={
          <Link href={active ? `/statistik?saison=${active.id}` : "/statistik"} className="inline-flex min-h-10 items-center text-[15px] text-forest-ink">
            Statistik
          </Link>
        }
      />
      <div className="flex flex-col gap-4">
        <SeasonTabs seasons={seasons} active={active?.id ?? null} hrefFor={(id) => `/trainings/historie?saison=${id}`} />

        {past.length === 0 ? (
          <Card>
            <p className="text-[15px] text-muted">In dieser Saison gibt es noch keine vergangenen Trainings.</p>
          </Card>
        ) : (
          [...months.entries()].map(([month, list]) => (
            <Card key={month} title={dayLabel(list[0].start, "MMMM yyyy")}>
              <ul className="-my-1 flex flex-col divide-y divide-line">
                {list.map((t) => {
                  const rows = attendance.filter((a) => a.trainingId === t.id);
                  const present = rows.filter((a) => a.present && schnalzerIds.has(a.profileId)).length;
                  const coach = coachPresent(t, rows, coachIds);
                  const minutes = Math.round((t.end.getTime() - t.start.getTime()) / 60_000);
                  return (
                    <li key={t.id}>
                      <Link href={`/trainings/${t.id}`} className="flex items-center justify-between gap-3 py-3">
                        <div className={`min-w-0 ${t.status === "cancelled" ? "opacity-60" : ""}`}>
                          <p className={`font-medium ${t.status === "cancelled" ? "line-through" : ""}`}>{dayLabel(t.start, "EEEE, d.M.")}</p>
                          <p className="truncate text-sm text-muted">
                            {timeRange(t.start, t.end)} Uhr · {minutes} Min.
                            {t.status === "cancelled" && t.cancelReason ? ` · ${t.cancelReason}` : ""}
                          </p>
                        </div>
                        <span className="flex shrink-0 items-center gap-2">
                          {t.status === "cancelled" ? (
                            <Badge tone="danger">abgesagt</Badge>
                          ) : t.status === "confirmed" ? (
                            <Badge tone="gold">{manager ? "eintragen" : "offen"}</Badge>
                          ) : rows.length > 0 ? (
                            <span className="text-right text-sm leading-tight">
                              <span className="block font-semibold tabular-nums">{present} da</span>
                              <span className={coach ? "text-forest-ink" : "text-gold"}>{coach ? "mit Coach" : "ohne Coach"}</span>
                            </span>
                          ) : (
                            <Badge>abgeschlossen</Badge>
                          )}
                          <ChevronRightIcon className="size-5 text-muted" />
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
