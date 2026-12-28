"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getActiveMembers, getAvailabilityRows } from "@/lib/availability/queries";
import { canManageTrainings, requireMember, type CurrentMember } from "@/lib/auth";
import { evaluateTraining } from "@/lib/scheduling";
import { getSchedulingSettings, getTraining, getWeekPlans } from "@/lib/scheduling/queries";
import {
  trainingCancelledMessage,
  trainingChangedMessage,
  trainingConfirmedMessage,
  trainingReopenedMessage,
} from "@/lib/notifications";
import { notify } from "@/lib/notifications/send";
import { createClient } from "@/lib/supabase/server";
import { addDays, mondayOf, viennaToUtc } from "@/lib/time";

export interface ActionState {
  error?: string;
  success?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f-]{36}$/i;

async function requireManager(): Promise<CurrentMember | null> {
  const me = await requireMember();
  return canManageTrainings(me) ? me : null;
}

function failure(what: string, error: { code?: string; message?: string }): ActionState {
  console.error(`${what} fehlgeschlagen:`, error.code, error.message);
  if (error.code === "23P01") return { error: "Zu dieser Zeit gibt es schon ein anderes Training." };
  if (error.code === "42501") return { error: "Dafür fehlt dir die Berechtigung (nur Coach oder Admin)." };
  return { error: `${what} nicht möglich (${error.code ?? "unbekannt"}).` };
}

async function seasonIdFor(date: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("seasons")
    .select("id")
    .lte("starts_on", date)
    .gte("ends_on", date)
    .maybeSingle();
  return data?.id ?? null;
}

function refresh() {
  revalidatePath("/", "layout");
}

/** Einen Vorschlag als Training bestätigen. Die Startzeit wird gegen die frisch berechneten Vorschläge geprüft. */
export async function confirmSuggestion(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireManager();
  if (!me) return { error: "Nur Coach oder Admin können Trainings bestätigen." };
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  if (!DATE.test(date) || !TIME.test(time)) return { error: "Ungültiger Termin." };

  const [plan] = await getWeekPlans([mondayOf(date)]);
  const suggestion = plan.suggestions.find((s) => s.date === date && s.startTimes.includes(time));
  if (!suggestion)
    return { error: "Dieser Termin ist nicht mehr möglich, weil sich Verfügbarkeiten geändert haben. Bitte Seite neu laden." };

  const settings = await getSchedulingSettings();
  const start = viennaToUtc(date, time);
  const end = new Date(start.getTime() + settings.durationMin * 60_000);
  const [members, rows] = await Promise.all([getActiveMembers(), getAvailabilityRows(date, addDays(date, 1))]);
  const check = evaluateTraining(start, settings.durationMin, members, rows);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trainings")
    .insert({
      period: `[${start.toISOString()},${end.toISOString()})`,
      season_id: await seasonIdFor(date),
      location: settings.location,
      with_coach: check.coach.length > 0,
      confirmed_by: me.id,
      status: "confirmed",
    })
    .select("id")
    .single();
  if (error || !data) return failure("Bestätigen", error ?? {});

  await notify(
    "all",
    trainingConfirmedMessage({ id: data.id, start, end, withCoach: check.coach.length > 0, location: settings.location }),
    { exclude: [me.id] },
  );
  refresh();
  redirect(`/trainings/${data.id}?hinweis=bestaetigt`);
}

/** Datum, Beginn oder Dauer eines bestätigten Trainings ändern */
export async function updateTraining(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireManager();
  if (!me) return { error: "Nur Coach oder Admin können Trainings ändern." };
  const id = String(formData.get("id") ?? "");
  const date = String(formData.get("date") ?? "");
  const time = String(formData.get("time") ?? "");
  const duration = Number(formData.get("duration") ?? 0);
  const notes = String(formData.get("notes") ?? "").trim().slice(0, 500);
  if (!UUID.test(id) || !DATE.test(date) || !TIME.test(time)) return { error: "Bitte Datum und Uhrzeit angeben." };
  if (!Number.isInteger(duration) || duration < 30 || duration > 240) return { error: "Die Dauer muss zwischen 30 und 240 Minuten liegen." };

  const training = await getTraining(id);
  if (!training) return { error: "Training nicht gefunden." };
  if (training.status !== "confirmed") return { error: "Nur geplante Trainings können geändert werden." };

  const start = viennaToUtc(date, time);
  const end = new Date(start.getTime() + duration * 60_000);
  const [members, rows] = await Promise.all([getActiveMembers(), getAvailabilityRows(date, addDays(date, 1))]);
  const check = evaluateTraining(start, duration, members, rows);

  const supabase = await createClient();
  const { error } = await supabase
    .from("trainings")
    .update({
      period: `[${start.toISOString()},${end.toISOString()})`,
      season_id: await seasonIdFor(date),
      with_coach: check.coach.length > 0,
      notes: notes || null,
    })
    .eq("id", id);
  if (error) return failure("Ändern", error);

  const timeChanged = training.start.getTime() !== start.getTime() || training.end.getTime() !== end.getTime();
  if (timeChanged || (notes || null) !== training.notes) {
    await notify(
      "all",
      trainingChangedMessage(training, { id, start, end, withCoach: check.coach.length > 0, location: training.location }),
      { exclude: [me.id] },
    );
  }
  refresh();
  return { success: `Gespeichert. Zu dieser Zeit können ${check.schnalzer.length} Schnalzer${check.coach.length ? " und der Coach" : ", kein Coach"}.` };
}

export async function cancelTraining(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireManager();
  if (!me) return { error: "Nur Coach oder Admin können Trainings absagen." };
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300);
  if (!UUID.test(id)) return { error: "Training nicht gefunden." };
  if (!reason) return { error: "Bitte kurz einen Grund angeben." };
  const training = await getTraining(id);
  if (!training || training.status !== "confirmed") return { error: "Nur geplante Trainings können abgesagt werden." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("trainings")
    .update({ status: "cancelled", cancel_reason: reason })
    .eq("id", id)
    .eq("status", "confirmed");
  if (error) return failure("Absagen", error);
  if (training.end.getTime() > Date.now()) {
    await notify("all", trainingCancelledMessage(training, reason), { exclude: [me.id] });
  }
  refresh();
  redirect(`/trainings/${id}?hinweis=abgesagt`);
}

export async function reopenTraining(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireManager();
  if (!me) return { error: "Nur Coach oder Admin." };
  const id = String(formData.get("id") ?? "");
  const training = UUID.test(id) ? await getTraining(id) : null;
  if (!training) return { error: "Training nicht gefunden." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("trainings")
    .update({ status: "confirmed", cancel_reason: null })
    .eq("id", id);
  if (error) return failure("Wiederherstellen", error);
  if (training.status === "cancelled" && training.end.getTime() > Date.now()) {
    await notify("all", trainingReopenedMessage(training), { exclude: [me.id] });
  }
  refresh();
  redirect(`/trainings/${id}?hinweis=geplant`);
}

/**
 * Tatsächliche Anwesenheit speichern. Ein geplantes Training wird dabei
 * abgeschlossen. Erfasst wird für jedes aufgelistete Mitglied „da“ oder „nicht da“.
 */
export async function saveAttendance(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireManager();
  if (!me) return { error: "Nur Coach oder Admin können die Anwesenheit eintragen." };
  const id = String(formData.get("id") ?? "");
  const training = UUID.test(id) ? await getTraining(id) : null;
  if (!training) return { error: "Training nicht gefunden." };
  if (training.status === "cancelled") return { error: "Für ein abgesagtes Training gibt es keine Anwesenheit." };
  if (training.start.getTime() > Date.now()) return { error: "Die Anwesenheit kann erst ab Trainingsbeginn eingetragen werden." };

  const listed = formData.getAll("member").map(String).filter((m) => UUID.test(m));
  const present = new Set(formData.getAll("present").map(String));
  if (listed.length === 0) return { error: "Keine Mitglieder ausgewählt." };

  const supabase = await createClient();
  const { error } = await supabase.from("training_attendance").upsert(
    listed.map((profile_id) => ({
      training_id: id,
      profile_id,
      present: present.has(profile_id),
      recorded_by: me.id,
      recorded_at: new Date().toISOString(),
    })),
    { onConflict: "training_id,profile_id" },
  );
  if (error) return failure("Anwesenheit speichern", error);

  if (training.status === "confirmed") {
    // Ab jetzt gilt der gespeicherte Wert, deshalb den aktuellen Stand festhalten
    const { error: completeError } = await supabase
      .from("trainings")
      .update({ status: "completed", with_coach: training.withCoach })
      .eq("id", id);
    if (completeError) return failure("Abschließen", completeError);
    refresh();
    redirect(`/trainings/${id}?hinweis=abgeschlossen`);
  }
  refresh();
  return { success: `Gespeichert: ${[...present].filter((p) => listed.includes(p)).length} anwesend.` };
}
