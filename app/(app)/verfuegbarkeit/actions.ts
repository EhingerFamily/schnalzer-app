"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dayRange, gridSlots, shiftRowsByWeeks, slotsToWindows, weekDays } from "@/lib/availability";
import { currentSeasonEnd, getAvailabilityRows, getPlanningSettings } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { addDays, mondayOf, todayInVienna } from "@/lib/time";

export interface ActionState {
  error?: string;
  success?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Für wen wird eingetragen? Man selbst, oder als Admin für ein anderes Mitglied. */
async function targetProfile(formData: FormData): Promise<string> {
  const member = await requireMember();
  const requested = String(formData.get("profile_id") ?? "");
  if (!requested || requested === member.id) return member.id;
  if (!member.isAdmin) throw new Error("Nur Administratoren dürfen für andere eintragen.");
  return requested;
}

function backTo(path: string, profileId: string, selfId: string, params: Record<string, string> = {}) {
  const q = new URLSearchParams(params);
  if (profileId !== selfId) q.set("fuer", profileId);
  const s = q.toString();
  return s ? `${path}?${s}` : path;
}

function failure(what: string, error: { code?: string; message?: string }): ActionState {
  console.error(`${what} fehlgeschlagen:`, error.code, error.message);
  if (error.code === "P0001" || error.code === "23P01")
    return { error: "Die Zeiten überschneiden sich mit einem anderen Eintrag. Bitte Seite neu laden und nochmal versuchen." };
  if (error.code === "PGRST202" || error.code === "42883")
    return { error: "Die Datenbank ist noch nicht auf Phase 3 aktualisiert. Bitte das SQL-Update ausführen." };
  return { error: `${what} nicht möglich (${error.code ?? "unbekannt"}).` };
}

type Window = { start: Date; end: Date; status?: "available" | "unavailable" };

async function replaceRange(profileId: string, start: Date, end: Date, windows: Window[]) {
  const supabase = await createClient();
  return supabase.rpc("replace_availability", {
    p_profile: profileId,
    p_range: `[${start.toISOString()},${end.toISOString()})`,
    p_windows: windows.map((w) => ({ start: w.start.toISOString(), end: w.end.toISOString(), status: w.status ?? "available" })),
  });
}

/** Einen Tag speichern, optional dieselben Zeiten auf weitere Tage übernehmen */
export async function saveDay(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireMember();
  const profileId = await targetProfile(formData);
  const date = String(formData.get("date") ?? "");
  const mode = formData.get("clear") ? "clear" : String(formData.get("mode") ?? "available");
  if (!DATE.test(date)) return { error: "Ungültiges Datum." };

  const { grid } = await getPlanningSettings();
  const allowed = new Set(gridSlots(grid));
  const slots = String(formData.get("slots") ?? "")
    .split(",")
    .filter((s) => allowed.has(s));
  const copyTo = formData.getAll("copy_to").map(String).filter((d) => DATE.test(d) && d !== date);

  if (mode === "available" && slots.length === 0)
    return { error: "Bitte mindestens ein Zeitfenster antippen, oder „Nicht verfügbar“ wählen." };

  for (const day of [date, ...copyTo]) {
    const range = dayRange(day);
    const windows: Window[] =
      mode === "unavailable"
        ? [{ ...range, status: "unavailable" }]
        : mode === "clear"
          ? []
          : slotsToWindows(day, slots, grid.stepMin);
    const { error } = await replaceRange(profileId, range.start, range.end, windows);
    if (error) return failure("Speichern", error);
  }

  revalidatePath("/", "layout");
  // Mit den Pfeilen weitergeblättert: gleich zum gewählten Tag statt zurück zur Woche
  const goTo = String(formData.get("go_to") ?? "");
  if (DATE.test(goTo)) redirect(backTo(`/verfuegbarkeit/tag/${goTo}`, profileId, me.id, { gespeichert: date }));
  redirect(backTo("/verfuegbarkeit", profileId, me.id, { woche: mondayOf(date), gespeichert: "1" }));
}

/** Woche auf die nächste Woche oder alle Wochen bis Saisonende kopieren */
export async function copyWeek(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profileId = await targetProfile(formData);
  const monday = String(formData.get("monday") ?? "");
  const target = String(formData.get("target") ?? "next");
  if (!DATE.test(monday) || mondayOf(monday) !== monday) return { error: "Ungültige Woche." };

  const days = weekDays(monday);
  const rows = (await getAvailabilityRows(days[0], days[6], profileId)).map((r) => ({
    start: r.start,
    end: r.end,
    status: r.status,
  }));
  if (rows.length === 0) return { error: "In dieser Woche ist noch nichts eingetragen, das man kopieren könnte." };

  const seasonEnd = currentSeasonEnd();
  const weeks: number[] = [];
  if (target === "season") {
    for (let i = 1; addDays(monday, i * 7) <= seasonEnd && i <= 20; i++) weeks.push(i);
    if (weeks.length === 0) return { error: "Bis zum Saisonende gibt es keine weitere Woche." };
  } else weeks.push(1);

  for (const n of weeks) {
    const targetMonday = addDays(monday, n * 7);
    const start = dayRange(targetMonday).start;
    const end = dayRange(addDays(targetMonday, 6)).end;
    const { error } = await replaceRange(profileId, start, end, shiftRowsByWeeks(rows, n, targetMonday));
    if (error) return failure("Kopieren", error);
  }

  revalidatePath("/", "layout");
  return {
    success:
      weeks.length === 1 ? "Auf die nächste Woche kopiert." : `Auf ${weeks.length} weitere Wochen bis zum Saisonende kopiert.`,
  };
}

/** Abwesenheit (z. B. Urlaub): ganzer Zeitraum nicht verfügbar */
export async function saveAbsence(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const me = await requireMember();
  const profileId = await targetProfile(formData);
  const from = String(formData.get("from") ?? "");
  const to = String(formData.get("to") ?? "");
  if (!DATE.test(from) || !DATE.test(to)) return { error: "Bitte beide Tage auswählen." };
  if (to < from) return { error: "„Bis“ muss am oder nach „Von“ liegen." };
  if (addDays(from, 92) < to) return { error: "Höchstens drei Monate auf einmal." };

  const start = dayRange(from).start;
  const end = dayRange(to).end;
  const { error } = await replaceRange(profileId, start, end, [{ start, end, status: "unavailable" }]);
  if (error) return failure("Speichern", error);

  revalidatePath("/", "layout");
  redirect(backTo("/verfuegbarkeit", profileId, me.id, { woche: mondayOf(from), gespeichert: "1" }));
}

/** Wiederkehrende Zeiten anlegen (ein Eintrag pro gewähltem Wochentag) */
export async function addRule(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const profileId = await targetProfile(formData);
  const weekdays = [...new Set(formData.getAll("weekday").map((w) => Number(w)))].filter((w) => w >= 1 && w <= 7);
  const start = String(formData.get("start") ?? "");
  const end = String(formData.get("end") ?? "");
  const today = todayInVienna();
  const validFrom = String(formData.get("valid_from") || today);
  const validUntil = String(formData.get("valid_until") || currentSeasonEnd());

  if (weekdays.length === 0) return { error: "Bitte mindestens einen Wochentag wählen." };
  if (!TIME.test(start) || !TIME.test(end)) return { error: "Bitte Beginn und Ende wählen." };
  if (end <= start) return { error: "Das Ende muss nach dem Beginn liegen." };
  if (!DATE.test(validFrom) || !DATE.test(validUntil) || validUntil < validFrom)
    return { error: "Bitte einen gültigen Zeitraum wählen." };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("availability_rules")
    .select("weekday, start_time, end_time, valid_from, valid_until")
    .eq("profile_id", profileId)
    .in("weekday", weekdays);
  const clash = (existing ?? []).find(
    (r) =>
      String(r.start_time).slice(0, 5) < end &&
      String(r.end_time).slice(0, 5) > start &&
      r.valid_from <= validUntil &&
      (r.valid_until ?? "9999-12-31") >= validFrom,
  );
  if (clash) return { error: "An diesem Wochentag gibt es schon regelmäßige Zeiten, die sich damit überschneiden." };

  const { data: inserted, error } = await supabase
    .from("availability_rules")
    .insert(
      weekdays.map((weekday) => ({
        profile_id: profileId,
        weekday,
        start_time: start,
        end_time: end,
        status: "available",
        valid_from: validFrom,
        valid_until: validUntil,
      })),
    )
    .select("id");
  if (error) return failure("Speichern", error);

  const syncFrom = validFrom > today ? validFrom : today;
  let created = 0;
  for (const rule of inserted ?? []) {
    const { data: n, error: syncError } = await supabase.rpc("sync_availability_rule", {
      p_rule: rule.id,
      p_from: syncFrom,
      p_until: validUntil,
    });
    if (syncError) return failure("Eintragen", syncError);
    created += Number(n ?? 0);
  }

  revalidatePath("/", "layout");
  return {
    success:
      created === 1
        ? "Gespeichert. 1 Tag wurde eingetragen."
        : `Gespeichert. ${created} Tage wurden eingetragen. Tage, die du schon von Hand eingetragen hast, bleiben, wie sie sind.`,
  };
}

/** Regel löschen; künftige Einträge aus dieser Regel verschwinden, vergangene bleiben */
export async function deleteRule(formData: FormData): Promise<void> {
  const me = await requireMember();
  const profileId = await targetProfile(formData);
  const id = String(formData.get("rule_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_availability_rule", { p_rule: id, p_from: todayInVienna() });
  if (error) console.error("Regel löschen fehlgeschlagen:", error.code, error.message);
  revalidatePath("/", "layout");
  redirect(backTo("/verfuegbarkeit/regeln", profileId, me.id));
}
