"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getConfirmedTrainingsBetween, getEvent } from "@/lib/data";
import { seasonStartYearFor, type IsoDate } from "@/lib/season";
import { eventPeriod, toRange } from "@/lib/season/event-input";
import { createClient } from "@/lib/supabase/server";
import { addDays, formatVienna, viennaToUtc } from "@/lib/time";

export interface EventState {
  error?: string;
  success?: string;
}

const UUID = /^[0-9a-f-]{36}$/i;

function failure(what: string, error: { code?: string; message?: string }): EventState {
  console.error(`${what} fehlgeschlagen:`, error.code, error.message);
  if (error.code === "42501") return { error: "Dafür fehlt dir die Berechtigung (nur Admins)." };
  return { error: `${what} nicht möglich (${error.code ?? "unbekannt"}).` };
}

function refresh() {
  revalidatePath("/", "layout");
}

/** Legt die Saison mit Silvester-, Gemeinde- und Preisschnalzen an (oder ergänzt fehlende Termine). */
async function ensureSeason(startYear: number): Promise<{ id: string } | { error: EventState }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_season", { p_start_year: startYear });
  if (error || !data) return { error: failure("Saison anlegen", error ?? {}) };
  return { id: data as string };
}

export async function createSeason(_prev: EventState, formData: FormData): Promise<EventState> {
  await requireAdmin();
  const year = Number(formData.get("start_year"));
  if (!Number.isInteger(year) || year < 2000 || year > 2200) return { error: "Ungültiges Jahr." };
  const result = await ensureSeason(year);
  if ("error" in result) return result.error;
  refresh();
  return { success: `Saison ${year}/${String((year + 1) % 100).padStart(2, "0")} ist angelegt.` };
}

/** Hinweis, wenn am Tag der Veranstaltung schon ein Training geplant ist */
async function trainingWarning(start: Date): Promise<string> {
  const day = formatVienna(start, "yyyy-MM-dd");
  const trainings = await getConfirmedTrainingsBetween(viennaToUtc(day, "00:00"), viennaToUtc(addDays(day, 1), "00:00"));
  if (trainings.length === 0) return "";
  const times = trainings.map((t) => formatVienna(t.start, "HH:mm")).join(", ");
  return ` Achtung: An dem Tag ist schon ein Training geplant (${times} Uhr). Bitte unter „Trainings“ verschieben oder absagen.`;
}

function readFields(formData: FormData) {
  return {
    title: String(formData.get("title") ?? "").trim().slice(0, 80),
    date: String(formData.get("date") ?? ""),
    allDay: formData.get("all_day") === "on",
    start: String(formData.get("start") ?? ""),
    end: String(formData.get("end") ?? ""),
    location: String(formData.get("location") ?? "").trim().slice(0, 200),
    notes: String(formData.get("notes") ?? "").trim().slice(0, 1000),
  };
}

/** Neues Gaudischnalzen anlegen */
export async function createGaudi(_prev: EventState, formData: FormData): Promise<EventState> {
  const me = await requireAdmin();
  const f = readFields(formData);
  const period = eventPeriod(f);
  if ("error" in period) return { error: period.error };

  const season = await ensureSeason(seasonStartYearFor(f.date as IsoDate));
  if ("error" in season) return season.error;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .insert({
      season_id: season.id,
      type: "gaudi",
      title: f.title || "Gaudischnalzen",
      period: toRange(period),
      all_day: f.allDay,
      location: f.location || null,
      notes: f.notes || null,
      auto_generated: false,
      created_by: me.id,
    })
    .select("id")
    .single();
  if (error || !data) return failure("Anlegen", error ?? {});

  const warning = await trainingWarning(period.start);
  refresh();
  redirect(`/saison/${data.id}?hinweis=angelegt${warning ? "&training=1" : ""}`);
}

/** Datum, Uhrzeit, Ort und Notiz einer Veranstaltung ändern */
export async function updateEvent(_prev: EventState, formData: FormData): Promise<EventState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Veranstaltung nicht gefunden." };
  const event = await getEvent(id);
  if (!event) return { error: "Veranstaltung nicht gefunden." };

  const f = readFields(formData);
  const period = eventPeriod(f);
  if ("error" in period) return { error: period.error };

  const update: Record<string, unknown> = {
    period: toRange(period),
    all_day: f.allDay,
    location: f.location || null,
    notes: f.notes || null,
  };
  if (event.type === "gaudi") {
    update.title = f.title || "Gaudischnalzen";
    // Ein verschobenes Gaudischnalzen kann in eine andere Saison rutschen
    const season = await ensureSeason(seasonStartYearFor(f.date as IsoDate));
    if ("error" in season) return season.error;
    update.season_id = season.id;
  }

  const supabase = await createClient();
  const { error } = await supabase.from("events").update(update).eq("id", id);
  if (error) return failure("Speichern", error);

  const warning = await trainingWarning(period.start);
  refresh();
  return { success: `Gespeichert.${warning}` };
}

/** Nur Gaudischnalzen können gelöscht werden; die festen Termine gehören zu jeder Saison. */
export async function deleteEvent(_prev: EventState, formData: FormData): Promise<EventState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  if (!UUID.test(id)) return { error: "Veranstaltung nicht gefunden." };
  const event = await getEvent(id);
  if (!event) return { error: "Veranstaltung nicht gefunden." };
  if (event.type !== "gaudi") return { error: "Feste Termine der Saison können nicht gelöscht werden." };

  const supabase = await createClient();
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return failure("Löschen", error);
  refresh();
  redirect("/saison?hinweis=geloescht");
}
