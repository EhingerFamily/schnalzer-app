import "server-only";
import { parseRange } from "@/lib/data";
import { createClient, type Db } from "@/lib/supabase/server";
import { applyCurrentCoach, type BlockedTraining } from ".";

/** Setzt „mit Coach“ bei geplanten Trainings nach der aktuellen Verfügbarkeit der aktiven Coaches */
export async function withCurrentCoach<T extends BlockedTraining & { status: string }>(trainings: T[], db?: Db): Promise<T[]> {
  const planned = trainings.filter((t) => t.status === "confirmed");
  if (planned.length === 0) return trainings;
  const from = new Date(Math.min(...planned.map((t) => t.start.getTime()))).toISOString();
  const to = new Date(Math.max(...planned.map((t) => t.end.getTime()))).toISOString();

  const supabase = db ?? (await createClient());
  const { data, error } = await supabase
    .from("availability")
    .select("profile_id, period, status, profiles!inner(member_type, active)")
    .eq("profiles.member_type", "coach")
    .eq("profiles.active", true)
    .overlaps("period", `[${from},${to})`);
  if (error) {
    // Lieber der Stand vom Bestätigen als überall fälschlich „ohne Coach“
    console.error("Verfügbarkeit des Coaches lesen fehlgeschlagen:", error.code, error.message);
    return trainings;
  }
  return applyCurrentCoach(
    trainings,
    (data ?? []).map((r) => ({ profileId: r.profile_id, ...parseRange(r.period), status: r.status })),
  );
}
