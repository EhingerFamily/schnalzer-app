import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getActiveMembers, getAvailabilityRows } from "@/lib/availability/queries";
import { parseRange } from "@/lib/data";
import {
  availabilityMissingMessage,
  eventUpcomingMessage,
  membersMissingAvailability,
  newSuggestionDays,
  suggestionsMessage,
  weekInTrainingTime,
} from "@/lib/notifications";
import { notify } from "@/lib/notifications/send";
import { getWeekPlans } from "@/lib/scheduling/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";
import { addDays, formatVienna, mondayOf, todayInVienna, viennaToUtc } from "@/lib/time";

/**
 * Täglicher Lauf (Vercel Cron, siehe vercel.json):
 * 1. neue Terminvorschläge → Coach und Admins
 * 2. fehlende Verfügbarkeit → das betroffene Mitglied (einmal pro Woche)
 * 3. Veranstaltung morgen → alle
 * Vercel ruft die Adresse mit „Authorization: Bearer <CRON_SECRET>“ auf.
 */

function authorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET?.trim()) {
    return NextResponse.json({ error: "CRON_SECRET fehlt in Vercel" }, { status: 503 });
  }
  if (!authorized(request)) return NextResponse.json({ error: "Nicht erlaubt" }, { status: 401 });
  const admin = createAdminClient();
  if (!admin) return NextResponse.json({ error: "SUPABASE_SECRET_KEY fehlt in Vercel" }, { status: 503 });
  const db = admin as unknown as Db;

  const now = new Date();
  const today = todayInVienna(now);
  const thisMonday = mondayOf(today);
  const nextMonday = addDays(thisMonday, 7);
  const report: Record<string, unknown> = { today };

  const { data: seasonRow } = await db
    .from("seasons")
    .select("id, starts_on, ends_on")
    .gte("ends_on", today)
    .order("starts_on", { ascending: true })
    .limit(1)
    .maybeSingle();
  const season = seasonRow ?? null;
  const weeks = [thisMonday, nextMonday].filter((m) => weekInTrainingTime(m, season));
  report.weeks = weeks;

  try {
    report.suggestions = weeks.length ? await newSuggestions(db, weeks, now, season?.id ?? null) : 0;
  } catch (error) {
    console.error("Vorschläge prüfen fehlgeschlagen:", error);
    report.suggestions = "Fehler";
  }

  try {
    // Diese Woche erinnern bis Donnerstag, die nächste ab Freitag
    const remindWeeks = weeks.filter((m) => (m === thisMonday ? today <= addDays(thisMonday, 3) : today >= addDays(thisMonday, 4)));
    report.reminders = await missingAvailability(db, remindWeeks, thisMonday);
  } catch (error) {
    console.error("Erinnerungen fehlgeschlagen:", error);
    report.reminders = "Fehler";
  }

  try {
    report.events = await upcomingEvents(db, today);
  } catch (error) {
    console.error("Veranstaltungen prüfen fehlgeschlagen:", error);
    report.events = "Fehler";
  }

  console.log("Täglicher Lauf:", JSON.stringify(report));
  return NextResponse.json(report);
}

/** Empfohlene Termine, die noch nicht gemeldet wurden, speichern und Coach + Admins melden */
async function newSuggestions(db: Db, mondays: string[], now: Date, seasonId: string | null): Promise<number> {
  const plans = await getWeekPlans(mondays, now, db);
  let total = 0;
  for (const plan of plans) {
    const recommended = plan.suggestions.filter((s) => s.recommended && s.start > now);
    if (recommended.length === 0) continue;
    const { data: stored } = await db.from("training_suggestions").select("period").eq("week_start", plan.monday);
    const knownDates = (stored ?? []).map((r) => formatVienna(parseRange(r.period).start, "yyyy-MM-dd"));
    const fresh = newSuggestionDays(recommended, knownDates);
    if (fresh.length === 0) continue;

    const { error } = await db.from("training_suggestions").insert(
      fresh.map((s) => ({
        season_id: seasonId,
        week_start: plan.monday,
        period: `[${s.start.toISOString()},${s.end.toISOString()})`,
        schnalzer_count: s.schnalzer.length,
        coach_available: s.withCoach,
        score: s.score,
        available_member_ids: [...s.schnalzer, ...s.coach],
      })),
    );
    if (error) {
      console.error("Vorschläge speichern fehlgeschlagen:", error.code, error.message);
      continue;
    }
    await notify("managers", suggestionsMessage(plan.monday, fresh));
    total += fresh.length;
  }
  return total;
}

/** Mitglieder ohne jeden Eintrag in der Woche erinnern, einmal pro Woche */
async function missingAvailability(db: Db, mondays: string[], thisMonday: string): Promise<number> {
  if (mondays.length === 0) return 0;
  const members = await getActiveMembers(db);
  let total = 0;
  for (const monday of mondays) {
    const rows = await getAvailabilityRows(monday, addDays(monday, 6), undefined, db);
    const { data: reminded } = await db
      .from("notifications")
      .select("profile_id")
      .eq("type", "availability_missing")
      .eq("payload->>week", monday);
    const missing = membersMissingAvailability(
      members.map((m) => m.id),
      rows.map((r) => r.profileId),
      (reminded ?? []).map((r) => r.profile_id as string),
    );
    if (missing.length === 0) continue;
    await notify(missing, availabilityMissingMessage(monday, monday === thisMonday));
    total += missing.length;
  }
  return total;
}

/** Veranstaltungen, die heute oder morgen beginnen, einmal an alle melden */
async function upcomingEvents(db: Db, today: string): Promise<number> {
  const from = viennaToUtc(today, "00:00");
  const to = viennaToUtc(addDays(today, 2), "00:00");
  const { data: events } = await db
    .from("events")
    .select("id, title, period, all_day, location")
    .overlaps("period", `[${from.toISOString()},${to.toISOString()})`);
  let total = 0;
  for (const e of events ?? []) {
    const { start, end } = parseRange(e.period);
    if (start < from) continue; // hat schon begonnen
    const { count } = await db
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("type", "event_upcoming")
      .eq("payload->>event_id", e.id);
    if (count) continue;
    await notify("all", eventUpcomingMessage({ id: e.id, title: e.title, start, end, allDay: e.all_day, location: e.location }, today));
    total++;
  }
  return total;
}
