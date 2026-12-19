import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Lesezugriffe für die Seiten. Alle Abfragen laufen im Namen des
 * eingeloggten Mitglieds, die Datenbank prüft die Berechtigungen.
 */

/** Postgres liefert Zeitintervalle als Text, z. B. ["2027-01-05 17:00:00+00","2027-01-05 18:30:00+00") */
export function parseRange(range: string): { start: Date; end: Date } {
  const [start, end] = range
    .slice(1, -1)
    .split(",")
    .map((s) => new Date(s.trim().replace(/"/g, "").replace(" ", "T").replace(/\+00$/, "Z")));
  return { start, end };
}

export interface EventRow {
  id: string;
  type: "silvester" | "gemeinde" | "preis" | "gaudi";
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
}

export async function getUpcomingEvents(limit = 5): Promise<EventRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .select("id, type, title, period, all_day, location")
    .order("period", { ascending: true });
  if (error || !data) return [];
  const now = new Date();
  return data
    .map((e) => ({ ...e, ...parseRange(e.period), allDay: e.all_day }))
    .filter((e) => e.end > now)
    .slice(0, limit)
    .map(({ id, type, title, start, end, allDay, location }) => ({ id, type, title, start, end, allDay, location }));
}

export async function getNextTraining() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("trainings")
    .select("id, period, with_coach, location")
    .eq("status", "confirmed")
    .order("period", { ascending: true });
  const now = new Date();
  const next = (data ?? []).map((t) => ({ ...t, ...parseRange(t.period) })).find((t) => t.end > now);
  return next ?? null;
}

export async function getAnnouncements(limit = 3) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("announcements")
    .select("id, title, body, pinned, created_at")
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}

export async function getSeasonsWithEvents() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("seasons")
    .select("id, label, start_year, starts_on, ends_on, events(id, type, title, period, all_day, location)")
    .order("start_year", { ascending: false });
  return (data ?? []).map((s) => ({
    ...s,
    events: (s.events ?? [])
      .map((e) => ({ ...e, ...parseRange(e.period) }))
      .sort((a, b) => a.start.getTime() - b.start.getTime()),
  }));
}

export async function getGroupSettings() {
  const supabase = await createClient();
  const { data } = await supabase.from("group_settings").select("*").eq("id", 1).maybeSingle();
  return data;
}

export async function getMembers() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, member_type, is_admin, active")
    .order("member_type", { ascending: false })
    .order("display_name");
  return data ?? [];
}
