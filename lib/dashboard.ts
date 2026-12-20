import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parseRange } from "@/lib/data";
import { addDays, mondayOf, todayInVienna, weekRange } from "@/lib/time";

/**
 * Daten für das Dashboard: Verfügbarkeitsstand pro Mitglied und Woche,
 * Trainingsvorschläge kommen aus lib/scheduling. Betrachtet werden die aktuelle und die
 * nächste Kalenderwoche (Montag bis Sonntag, Wiener Zeit).
 */

export interface PlanningWeek {
  monday: string;
  start: Date;
  end: Date;
}

export function planningWeeks(today = todayInVienna()): PlanningWeek[] {
  const first = mondayOf(today);
  return [first, addDays(first, 7)].map((monday) => ({ monday, ...weekRange(monday) }));
}

export interface WeekStatus {
  /** Hat in dieser Woche irgendetwas eingetragen (verfügbar oder abgesagt) */
  entered: boolean;
  /** Stunden, die als verfügbar eingetragen sind */
  availableHours: number;
  /** Ausdrücklich als nicht verfügbar eingetragen */
  hasUnavailable: boolean;
}

export interface MemberAvailability {
  profileId: string;
  weeks: WeekStatus[];
  lastUpdated: Date | null;
}

export async function getAvailabilityOverview(weeks: PlanningWeek[]): Promise<Map<string, MemberAvailability>> {
  const supabase = await createClient();
  const from = weeks[0].start.toISOString();
  const to = weeks[weeks.length - 1].end.toISOString();
  const { data } = await supabase
    .from("availability")
    .select("profile_id, period, status, updated_at")
    .overlaps("period", `[${from},${to})`);

  const result = new Map<string, MemberAvailability>();
  for (const row of data ?? []) {
    const { start, end } = parseRange(row.period);
    let entry = result.get(row.profile_id);
    if (!entry) {
      entry = {
        profileId: row.profile_id,
        weeks: weeks.map(() => ({ entered: false, availableHours: 0, hasUnavailable: false })),
        lastUpdated: null,
      };
      result.set(row.profile_id, entry);
    }
    const updated = new Date(row.updated_at);
    if (!entry.lastUpdated || updated > entry.lastUpdated) entry.lastUpdated = updated;

    weeks.forEach((w, i) => {
      const s = Math.max(start.getTime(), w.start.getTime());
      const e = Math.min(end.getTime(), w.end.getTime());
      if (e <= s) return;
      const status = entry.weeks[i];
      status.entered = true;
      if (row.status === "available") status.availableHours += (e - s) / 3_600_000;
      else status.hasUnavailable = true;
    });
  }
  return result;
}

export async function countTrainingsInSeason(seasonStart: string, seasonEnd: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trainings")
    .select("status, period")
    .overlaps("period", `[${seasonStart},${addDays(seasonEnd, 1)})`);
  const rows = data ?? [];
  return {
    confirmed: rows.filter((r) => r.status !== "cancelled").length,
    completed: rows.filter((r) => r.status === "completed").length,
    cancelled: rows.filter((r) => r.status === "cancelled").length,
  };
}
