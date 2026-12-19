"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export interface SettingsState {
  error?: string;
  success?: string;
}

function int(formData: FormData, name: string): number {
  return Number.parseInt(String(formData.get(name) ?? ""), 10);
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function updateSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  await requireAdmin();

  const groupName = String(formData.get("group_name") ?? "").trim();
  const location = String(formData.get("training_location") ?? "").trim();
  const duration = int(formData, "training_duration_min");
  const minSchnalzer = int(formData, "min_schnalzer");
  const perWeekMin = int(formData, "trainings_per_week_min");
  const perWeekMax = int(formData, "trainings_per_week_max");
  const earliest = String(formData.get("earliest_start") ?? "");
  const latest = String(formData.get("latest_end") ?? "");

  if (!groupName) return { error: "Bitte einen Gruppennamen eingeben." };
  if (!(duration >= 30 && duration <= 240)) return { error: "Die Trainingsdauer muss zwischen 30 und 240 Minuten liegen." };
  if (!(minSchnalzer >= 1 && minSchnalzer <= 20)) return { error: "Die Mindestbesetzung muss zwischen 1 und 20 liegen." };
  if (!(perWeekMin >= 0 && perWeekMin <= 7 && perWeekMax >= 1 && perWeekMax <= 7))
    return { error: "Trainings pro Woche: bitte Werte zwischen 0 und 7." };
  if (perWeekMax < perWeekMin) return { error: "„Höchstens“ muss mindestens so groß sein wie „mindestens“." };
  if (!TIME.test(earliest) || !TIME.test(latest)) return { error: "Bitte die Uhrzeiten als HH:MM eingeben." };
  if (latest <= earliest) return { error: "„Spätestes Ende“ muss nach „frühester Beginn“ liegen." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("group_settings")
    .update({
      group_name: groupName,
      training_location: location || null,
      training_duration_min: duration,
      min_schnalzer: minSchnalzer,
      trainings_per_week_min: perWeekMin,
      trainings_per_week_max: perWeekMax,
      earliest_start: earliest,
      latest_end: latest,
    })
    .eq("id", 1);
  if (error) {
    console.error("Einstellungen speichern fehlgeschlagen:", error.code, error.message);
    return { error: `Speichern nicht möglich (${error.code ?? "unbekannt"}).` };
  }
  revalidatePath("/", "layout");
  return { success: "Einstellungen gespeichert." };
}
