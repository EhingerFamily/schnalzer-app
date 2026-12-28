import "server-only";
import { getActiveMembers, getAvailabilityRows } from "@/lib/availability/queries";
import { parseRange } from "@/lib/data";
import { createClient, type Db } from "@/lib/supabase/server";
import { addDays, viennaToUtc } from "@/lib/time";
import { withCurrentCoach } from "./coach";
import { planWeek, type SchedulingSettings, type WeekPlan } from ".";

/**
 * Lädt alles, was die Terminfindung braucht, und rechnet die Vorschläge
 * für die angefragten Wochen aus. Die Vorschläge werden bei jedem Aufruf
 * frisch aus den aktuellen Verfügbarkeiten berechnet (serverseitig), damit
 * sie nie veraltet sind.
 */

export async function getSchedulingSettings(db?: Db): Promise<SchedulingSettings & { location: string | null }> {
  const supabase = db ?? (await createClient());
  const { data } = await supabase
    .from("group_settings")
    .select(
      "training_duration_min, min_schnalzer, slot_step_min, earliest_start, latest_end, trainings_per_week_min, trainings_per_week_max, training_location",
    )
    .eq("id", 1)
    .maybeSingle();
  return {
    durationMin: data?.training_duration_min ?? 90,
    minSchnalzer: data?.min_schnalzer ?? 9,
    stepMin: data?.slot_step_min ?? 15,
    earliestStart: String(data?.earliest_start ?? "08:00").slice(0, 5),
    latestEnd: String(data?.latest_end ?? "22:00").slice(0, 5),
    perWeekMin: data?.trainings_per_week_min ?? 2,
    perWeekMax: data?.trainings_per_week_max ?? 3,
    location: data?.training_location ?? null,
  };
}

export interface TrainingRow {
  id: string;
  start: Date;
  end: Date;
  status: "confirmed" | "cancelled" | "completed";
  withCoach: boolean;
  location: string | null;
  cancelReason: string | null;
  notes: string | null;
  confirmedBy: string | null;
}

function toTraining(t: {
  id: string;
  period: string;
  status: TrainingRow["status"];
  with_coach: boolean;
  location: string | null;
  cancel_reason: string | null;
  notes: string | null;
  confirmed_by: string | null;
}): TrainingRow {
  return {
    id: t.id,
    ...parseRange(t.period),
    status: t.status,
    withCoach: t.with_coach,
    location: t.location,
    cancelReason: t.cancel_reason,
    notes: t.notes,
    confirmedBy: t.confirmed_by,
  };
}

const TRAINING_COLUMNS = "id, period, status, with_coach, location, cancel_reason, notes, confirmed_by";

/** Trainings (alle Status), die den Zeitraum der Kalendertage [from, to] berühren */
export async function getTrainings(fromDate: string, toDate: string, db?: Db): Promise<TrainingRow[]> {
  const supabase = db ?? (await createClient());
  const from = viennaToUtc(fromDate, "00:00").toISOString();
  const to = viennaToUtc(addDays(toDate, 1), "00:00").toISOString();
  const { data, error } = await supabase
    .from("trainings")
    .select(TRAINING_COLUMNS)
    .overlaps("period", `[${from},${to})`)
    .order("period", { ascending: true });
  if (error) console.error("Trainings lesen fehlgeschlagen:", error.code, error.message);
  return withCurrentCoach((data ?? []).map(toTraining), supabase);
}

/** Das laufende oder nächste geplante Training */
export async function getNextTraining(): Promise<TrainingRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .select(TRAINING_COLUMNS)
    .eq("status", "confirmed")
    .order("period", { ascending: true });
  if (error) console.error("Nächstes Training lesen fehlgeschlagen:", error.code, error.message);
  const now = new Date();
  const next = (data ?? []).map(toTraining).find((t) => t.end > now);
  return next ? (await withCurrentCoach([next], supabase))[0] : null;
}

export async function getTraining(id: string): Promise<TrainingRow | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("trainings").select(TRAINING_COLUMNS).eq("id", id).maybeSingle();
  return data ? (await withCurrentCoach([toTraining(data)], supabase))[0] : null;
}

/** Wochenpläne für mehrere aufeinanderfolgende Wochen (Montage aufsteigend) */
export async function getWeekPlans(mondays: string[], now = new Date(), db?: Db): Promise<WeekPlan[]> {
  const first = mondays[0];
  const last = addDays(mondays[mondays.length - 1], 6);
  const supabase = db ?? (await createClient());
  const from = viennaToUtc(first, "00:00").toISOString();
  const to = viennaToUtc(addDays(last, 1), "00:00").toISOString();

  const [members, settings, rows, events, trainings] = await Promise.all([
    getActiveMembers(supabase),
    getSchedulingSettings(supabase),
    getAvailabilityRows(first, last, undefined, supabase),
    supabase.from("events").select("period").overlaps("period", `[${from},${to})`),
    getTrainings(first, last, supabase),
  ]);
  const eventIntervals = (events.data ?? []).map((e) => parseRange(e.period));
  const active = trainings.filter((t) => t.status !== "cancelled");

  return mondays.map((monday) =>
    planWeek({ monday, members, rows, events: eventIntervals, trainings: active, settings, now }),
  );
}
