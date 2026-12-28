import "server-only";
import { parseRange } from "@/lib/data";
import { withCurrentCoach } from "@/lib/scheduling/coach";
import { createClient, type Db } from "@/lib/supabase/server";
import { seasonDates, seasonStartYearFor, type IsoDate } from "@/lib/season";
import { addDays, todayInVienna, viennaToUtc } from "@/lib/time";
import type { AvailabilityRow, GridSpec, MemberInfo } from ".";

/** Alle Einträge (optional eines Mitglieds), die den Zeitraum der Kalendertage [from, to] berühren */
export async function getAvailabilityRows(
  fromDate: string,
  toDate: string,
  profileId?: string,
  db?: Db,
): Promise<AvailabilityRow[]> {
  const supabase = db ?? (await createClient());
  const from = viennaToUtc(fromDate, "00:00").toISOString();
  const to = viennaToUtc(addDays(toDate, 1), "00:00").toISOString();
  let query = supabase
    .from("availability")
    .select("profile_id, period, status, source_rule_id")
    .overlaps("period", `[${from},${to})`);
  if (profileId) query = query.eq("profile_id", profileId);
  const { data, error } = await query;
  if (error) console.error("Verfügbarkeit lesen fehlgeschlagen:", error.code, error.message);
  return (data ?? []).map((r) => ({
    profileId: r.profile_id,
    ...parseRange(r.period),
    status: r.status,
    ruleId: r.source_rule_id,
  }));
}

export interface RuleRow {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
  validFrom: string;
  validUntil: string | null;
}

export async function getRules(profileId: string): Promise<RuleRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("availability_rules")
    .select("id, weekday, start_time, end_time, valid_from, valid_until")
    .eq("profile_id", profileId)
    .eq("status", "available")
    .order("weekday")
    .order("start_time");
  return (data ?? []).map((r) => ({
    id: r.id,
    weekday: r.weekday,
    startTime: String(r.start_time).slice(0, 5),
    endTime: String(r.end_time).slice(0, 5),
    validFrom: r.valid_from,
    validUntil: r.valid_until,
  }));
}

/** Aktive Mitglieder für Übersichten, Coach zuerst */
export async function getActiveMembers(db?: Db): Promise<(MemberInfo & { availabilityUpdatedAt: Date | null })[]> {
  const supabase = db ?? (await createClient());
  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, member_type, availability_updated_at")
    .eq("active", true);
  if (error) console.error("Mitglieder lesen fehlgeschlagen:", error.code, error.message);
  return (data ?? [])
    .map((p) => ({
      id: p.id,
      displayName: p.display_name,
      memberType: p.member_type,
      availabilityUpdatedAt: p.availability_updated_at ? new Date(p.availability_updated_at) : null,
    }))
    .sort((a, b) =>
      a.memberType !== b.memberType ? (a.memberType === "coach" ? -1 : 1) : a.displayName.localeCompare(b.displayName, "de"),
    );
}

export interface PlanningSettings {
  grid: GridSpec;
  durationMin: number;
  minSchnalzer: number;
}

/** Zeitraster und Regeln aus den Gruppeneinstellungen. Eingetragen wird in halben Stunden. */
export async function getPlanningSettings(): Promise<PlanningSettings> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("group_settings")
    .select("earliest_start, latest_end, training_duration_min, min_schnalzer")
    .eq("id", 1)
    .maybeSingle();
  const floorHalf = (t: string) => `${t.slice(0, 2)}:${Number(t.slice(3, 5)) >= 30 ? "30" : "00"}`;
  const ceilHalf = (t: string) => {
    const m = Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    const r = Math.min(24 * 60, Math.ceil(m / 30) * 30);
    return `${String(Math.floor(r / 60)).padStart(2, "0")}:${r % 60 ? "30" : "00"}`;
  };
  return {
    grid: {
      from: floorHalf(String(data?.earliest_start ?? "08:00")),
      to: ceilHalf(String(data?.latest_end ?? "22:00")),
      stepMin: 30,
    },
    durationMin: data?.training_duration_min ?? 90,
    minSchnalzer: data?.min_schnalzer ?? 9,
  };
}

/** Ende der laufenden (oder nächsten) Saison; bis dorthin werden Regeln eingetragen und Wochen kopiert */
export function currentSeasonEnd(today = todayInVienna()): string {
  return seasonDates(seasonStartYearFor(today as IsoDate)).seasonEnd;
}

/** Veranstaltungen und bestätigte Trainings in einem Zeitraum (für Markierungen im Kalender) */
export async function getCalendarItems(fromDate: string, toDate: string) {
  const supabase = await createClient();
  const from = viennaToUtc(fromDate, "00:00").toISOString();
  const to = viennaToUtc(addDays(toDate, 1), "00:00").toISOString();
  const [events, trainings] = await Promise.all([
    supabase.from("events").select("id, type, title, period, all_day").overlaps("period", `[${from},${to})`),
    supabase.from("trainings").select("id, period, with_coach, status").neq("status", "cancelled").overlaps("period", `[${from},${to})`),
  ]);
  return {
    events: (events.data ?? []).map((e) => ({ id: e.id, type: e.type, title: e.title, allDay: e.all_day, ...parseRange(e.period) })),
    trainings: await withCurrentCoach(
      (trainings.data ?? []).map((t) => ({
        id: t.id as string,
        withCoach: t.with_coach as boolean,
        status: t.status as string,
        ...parseRange(t.period),
      })),
      supabase,
    ),
  };
}

export type CalendarItems = Awaited<ReturnType<typeof getCalendarItems>>;
