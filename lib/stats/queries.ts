import "server-only";
import { parseRange } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { SeasonInfo, StatAttendance, StatMember, StatTraining } from ".";

/** Erfasste Anwesenheit eines Trainings */
export async function getAttendance(trainingId: string): Promise<StatAttendance[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("training_attendance")
    .select("training_id, profile_id, present")
    .eq("training_id", trainingId);
  if (error) console.error("Anwesenheit lesen fehlgeschlagen:", error.code, error.message);
  return (data ?? []).map((a) => ({ trainingId: a.training_id, profileId: a.profile_id, present: a.present }));
}

/** Alle Mitglieder, auch deaktivierte (für Historie und Statistik) */
export async function getAllMembers(): Promise<StatMember[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").select("id, display_name, member_type, active");
  if (error) console.error("Mitglieder lesen fehlgeschlagen:", error.code, error.message);
  return (data ?? [])
    .map((p) => ({ id: p.id, displayName: p.display_name, memberType: p.member_type, active: p.active }))
    .sort((a, b) =>
      a.memberType !== b.memberType ? (a.memberType === "coach" ? -1 : 1) : a.displayName.localeCompare(b.displayName, "de"),
    );
}


export async function getSeasons(): Promise<SeasonInfo[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("seasons")
    .select("id, label, start_year, starts_on, ends_on")
    .order("start_year", { ascending: false });
  return (data ?? []).map((s) => ({ id: s.id, label: s.label, startYear: s.start_year, startsOn: s.starts_on, endsOn: s.ends_on }));
}

export interface HistoryTraining extends StatTraining {
  location: string | null;
  cancelReason: string | null;
}

/** Alle Trainings samt Anwesenheit (eine Pass hat wenige Dutzend Trainings pro Saison) */
export async function getTrainingHistory(): Promise<{ trainings: HistoryTraining[]; attendance: StatAttendance[] }> {
  const supabase = await createClient();
  const [trainings, attendance] = await Promise.all([
    supabase
      .from("trainings")
      .select("id, season_id, period, status, with_coach, location, cancel_reason")
      .order("period", { ascending: false }),
    supabase.from("training_attendance").select("training_id, profile_id, present"),
  ]);
  if (trainings.error) console.error("Trainings lesen fehlgeschlagen:", trainings.error.code, trainings.error.message);
  if (attendance.error) console.error("Anwesenheit lesen fehlgeschlagen:", attendance.error.code, attendance.error.message);
  return {
    trainings: (trainings.data ?? []).map((t) => ({
      id: t.id,
      seasonId: t.season_id,
      ...parseRange(t.period),
      status: t.status,
      withCoach: t.with_coach,
      location: t.location,
      cancelReason: t.cancel_reason,
    })),
    attendance: (attendance.data ?? []).map((a) => ({ trainingId: a.training_id, profileId: a.profile_id, present: a.present })),
  };
}

