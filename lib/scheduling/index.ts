import { dayRange, mergeIntervals, minutesToTime, timeToMinutes, weekDays, type AvailabilityRow, type Interval, type MemberInfo } from "@/lib/availability";
import { formatVienna, viennaToUtc } from "@/lib/time";

/**
 * Terminfindung (rein, ohne Datenbank, automatisch getestet).
 *
 * Regeln laut Programmieranweisung:
 * - Ein Training dauert `durationMin` Minuten, jede Person muss die ganze Zeit
 *   am Stück verfügbar sein (echte Intervalle, nicht nur Überschneidung).
 * - Mindestens `minSchnalzer` Schnalzer.
 * - Coach-Wochenregel: Gibt es in der Kalenderwoche (Mo–So) mindestens einen
 *   geeigneten Termin MIT Coach, wird kein Termin ohne Coach vorgeschlagen.
 *   Als „geeignet“ zählen noch kommende Termine und bereits bestätigte
 *   Trainings dieser Woche. Vergangene Möglichkeiten zählen nicht, sie helfen
 *   niemandem mehr.
 * - An Tagen mit Veranstaltung gibt es keine Vorschläge. Ein Tag, an dem schon
 *   ein Training bestätigt ist, bekommt keinen weiteren Vorschlag.
 * - Startzeiten im Raster `stepMin`, nur zwischen `earliestStart` und `latestEnd`.
 * - Startzeiten, deren Trainings sich überschneiden würden, ergeben genau
 *   einen Vorschlag (keine doppelten Vorschläge); die übrigen Startzeiten
 *   darin kann man beim Bestätigen wählen.
 * - Bewertung 0–100: Anzahl Schnalzer, Coach, Spielraum. Empfohlen werden
 *   2–3 Termine pro Woche, möglichst gleichmäßig über die Woche verteilt.
 */

export interface SchedulingSettings {
  durationMin: number;
  minSchnalzer: number;
  /** Raster der Startzeiten in Minuten (Standard 15) */
  stepMin: number;
  /** "08:00" */
  earliestStart: string;
  /** "22:00" – spätestes Trainingsende */
  latestEnd: string;
  perWeekMin: number;
  perWeekMax: number;
}

export interface BlockedTraining extends Interval {
  withCoach: boolean;
}

export interface SchedulingInput {
  /** Montag der Kalenderwoche */
  monday: string;
  members: MemberInfo[];
  rows: AvailabilityRow[];
  /** Veranstaltungen: deren Tage sind gesperrt */
  events: Interval[];
  /** Bestätigte (nicht abgesagte) Trainings */
  trainings: BlockedTraining[];
  settings: SchedulingSettings;
  now: Date;
}

export interface Candidate {
  start: Date;
  end: Date;
  schnalzer: string[];
  coach: string[];
}

export interface Suggestion {
  /** Eindeutig über die Startzeit, z. B. "2027-01-05T17:00:00.000Z" */
  id: string;
  date: string;
  /** Empfohlene Startzeit */
  start: Date;
  end: Date;
  /** Zeitraum, in dem ein Training mit derselben Besetzungsregel möglich ist */
  windowStart: Date;
  windowEnd: Date;
  /** Alle möglichen Startzeiten im Zeitraum, z. B. ["18:00", "18:15", …] */
  startTimes: string[];
  withCoach: boolean;
  /** IDs der verfügbaren Schnalzer zur empfohlenen Startzeit */
  schnalzer: string[];
  coach: string[];
  /** IDs der Schnalzer, die zur empfohlenen Zeit nicht können */
  missing: string[];
  score: number;
  recommended: boolean;
}

export type CoachRule =
  /** Es gibt Termine mit Coach, nur diese werden vorgeschlagen */
  | "with-coach"
  /** Kein Termin mit Coach möglich, deshalb Termine ohne Coach */
  | "without-coach"
  /** Gar kein Termin möglich */
  | "none";

export interface WeekPlan {
  monday: string;
  coachRule: CoachRule;
  suggestions: Suggestion[];
  /** Bestätigte Trainings in dieser Woche */
  confirmedCount: number;
  /** Tage mit Veranstaltung */
  eventDays: string[];
}

const MINUTE = 60_000;

/** Verfügbare Zeitfenster pro Mitglied, über Tagesgrenzen hinweg zusammengefasst */
function windowsByMember(rows: AvailabilityRow[], members: MemberInfo[]): Map<string, Interval[]> {
  const map = new Map<string, Interval[]>();
  for (const m of members) {
    map.set(m.id, mergeIntervals(rows.filter((r) => r.profileId === m.id && r.status === "available")));
  }
  return map;
}

function covers(windows: Interval[], start: Date, end: Date): boolean {
  return windows.some((w) => w.start.getTime() <= start.getTime() && w.end.getTime() >= end.getTime());
}

function overlaps(a: Interval, b: Interval): boolean {
  return a.start.getTime() < b.end.getTime() && a.end.getTime() > b.start.getTime();
}

/** Wer kann ein Training von start bis start+Dauer durchgehend? */
export function evaluateStart(
  start: Date,
  durationMin: number,
  members: MemberInfo[],
  windows: Map<string, Interval[]>,
): Candidate {
  const end = new Date(start.getTime() + durationMin * MINUTE);
  const free = members.filter((m) => covers(windows.get(m.id) ?? [], start, end));
  return {
    start,
    end,
    schnalzer: free.filter((m) => m.memberType === "schnalzer").map((m) => m.id),
    coach: free.filter((m) => m.memberType === "coach").map((m) => m.id),
  };
}

/** Bequeme Variante für einzelne Prüfungen (z. B. beim Bestätigen) */
export function evaluateTraining(start: Date, durationMin: number, members: MemberInfo[], rows: AvailabilityRow[]): Candidate {
  return evaluateStart(start, durationMin, members, windowsByMember(rows, members));
}

/**
 * „Mit Coach“ geplanter Trainings aus der aktuellen Verfügbarkeit der Coaches.
 * Der beim Bestätigen gespeicherte Wert wäre veraltet, sobald ein Coach seine
 * Zeiten danach ändert. Abgeschlossene und abgesagte Trainings bleiben, wie
 * sie gespeichert sind.
 */
export function applyCurrentCoach<T extends BlockedTraining & { status: string }>(
  trainings: T[],
  coachRows: Pick<AvailabilityRow, "profileId" | "start" | "end" | "status">[],
): T[] {
  const byCoach = new Map<string, Interval[]>();
  for (const r of coachRows) {
    if (r.status === "available") byCoach.set(r.profileId, [...(byCoach.get(r.profileId) ?? []), r]);
  }
  const windows = [...byCoach.values()].map(mergeIntervals);
  return trainings.map((t) =>
    t.status === "confirmed" ? { ...t, withCoach: windows.some((w) => covers(w, t.start, t.end)) } : t,
  );
}

/** Alle Startzeiten eines Tages im Raster, bei denen das Training vor latestEnd endet */
export function startTimesOfDay(settings: SchedulingSettings): string[] {
  const out: string[] = [];
  const last = timeToMinutes(settings.latestEnd) - settings.durationMin;
  for (let m = timeToMinutes(settings.earliestStart); m <= last; m += settings.stepMin) out.push(minutesToTime(m));
  return out;
}

/** Bewertung 0–100 */
export function scoreCandidate(
  c: { schnalzer: number; withCoach: boolean; spareMin: number },
  totalSchnalzer: number,
  minSchnalzer: number,
): number {
  const range = Math.max(1, totalSchnalzer - minSchnalzer + 1);
  const crew = 60 * Math.min(1, (c.schnalzer - minSchnalzer + 1) / range);
  const coach = c.withCoach ? 30 : 0;
  const spare = 10 * Math.min(1, Math.max(0, c.spareMin) / 60);
  return Math.round(crew + coach + spare);
}

function dayGap(a: string, b: string): number {
  return Math.abs(Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000));
}

/** Abzug, wenn ein Termin zu nah an einem schon gewählten liegt */
function spacingPenalty(date: string, chosen: string[]): number {
  if (chosen.length === 0) return 0;
  const gap = Math.min(...chosen.map((d) => dayGap(d, date)));
  if (gap <= 1) return 25;
  if (gap === 2) return 8;
  return 0;
}

/**
 * Wählt die empfohlenen Termine: bis zur Mindestanzahl immer den besten
 * (mit Abzug für Nähe zu anderen Trainings), darüber hinaus bis zur
 * Höchstanzahl nur, wenn mindestens ein freier Tag dazwischen liegt.
 */
function pickRecommended(suggestions: Suggestion[], confirmedDays: string[], perWeekMin: number, perWeekMax: number) {
  const chosen = [...confirmedDays];
  const pool = [...suggestions];
  while (chosen.length < perWeekMax) {
    const options = pool.filter((s) => !chosen.includes(s.date));
    if (options.length === 0) break;
    const ranked = options
      .map((s) => ({ s, value: s.score - spacingPenalty(s.date, chosen) }))
      .sort((a, b) => b.value - a.value || a.s.start.getTime() - b.s.start.getTime());
    const best = ranked[0].s;
    if (chosen.length >= perWeekMin && chosen.some((d) => dayGap(d, best.date) < 2)) break;
    best.recommended = true;
    chosen.push(best.date);
  }
}

export function planWeek(input: SchedulingInput): WeekPlan {
  const { monday, members, rows, events, trainings, settings, now } = input;
  const days = weekDays(monday);
  const windows = windowsByMember(rows, members);
  const totalSchnalzer = members.filter((m) => m.memberType === "schnalzer").length;
  const weekStart = dayRange(days[0]).start;
  const weekEnd = dayRange(days[6]).end;
  const weekTrainings = trainings.filter((t) => overlaps(t, { start: weekStart, end: weekEnd }));
  const trainingDays = new Set(weekTrainings.map((t) => formatVienna(t.start, "yyyy-MM-dd")));
  const eventDays = days.filter((d) => events.some((e) => overlaps(e, dayRange(d))));
  const starts = startTimesOfDay(settings);

  // 1. Alle gültigen Startzeiten der Woche (mindestens minSchnalzer, in der Zukunft, nicht gesperrt)
  const perDay = new Map<string, Candidate[]>();
  for (const date of days) {
    if (eventDays.includes(date) || trainingDays.has(date)) continue;
    const list: Candidate[] = [];
    for (const time of starts) {
      const start = viennaToUtc(date, time);
      if (start.getTime() <= now.getTime()) continue;
      const c = evaluateStart(start, settings.durationMin, members, windows);
      if (c.schnalzer.length < settings.minSchnalzer) continue;
      if (weekTrainings.some((t) => overlaps(t, c))) continue;
      list.push(c);
    }
    perDay.set(date, list);
  }

  // 2. Coach-Wochenregel
  const all = [...perDay.values()].flat();
  const coachPossible = all.some((c) => c.coach.length > 0) || weekTrainings.some((t) => t.withCoach);
  const coachRule: CoachRule = coachPossible ? "with-coach" : all.length > 0 ? "without-coach" : "none";
  const ok = (c: Candidate) => (coachPossible ? c.coach.length > 0 : true);

  // 3. Zusammenhängende Startzeiten zu einem Vorschlag bündeln
  const suggestions: Suggestion[] = [];
  const allSchnalzer = members.filter((m) => m.memberType === "schnalzer").map((m) => m.id);
  for (const [date, list] of perDay) {
    const valid = list.filter(ok);
    let group: Candidate[] = [];
    const flush = () => {
      if (group.length === 0) return;
      const best = [...group].sort(
        (a, b) =>
          b.schnalzer.length - a.schnalzer.length ||
          b.coach.length - a.coach.length ||
          a.start.getTime() - b.start.getTime(),
      )[0];
      const windowStart = group[0].start;
      const windowEnd = group[group.length - 1].end;
      const withCoach = best.coach.length > 0;
      suggestions.push({
        id: best.start.toISOString(),
        date,
        start: best.start,
        end: best.end,
        windowStart,
        windowEnd,
        startTimes: group.map((c) => formatVienna(c.start, "HH:mm")),
        withCoach,
        schnalzer: best.schnalzer,
        coach: best.coach,
        missing: allSchnalzer.filter((id) => !best.schnalzer.includes(id)),
        score: scoreCandidate(
          {
            schnalzer: best.schnalzer.length,
            withCoach,
            spareMin: (windowEnd.getTime() - windowStart.getTime()) / MINUTE - settings.durationMin,
          },
          totalSchnalzer,
          settings.minSchnalzer,
        ),
        recommended: false,
      });
      group = [];
    };
    for (const c of valid) {
      const prev = group[group.length - 1];
      // Neuer Vorschlag erst, wenn sich die Trainings nicht mehr überschneiden würden
      if (prev && c.start.getTime() >= prev.end.getTime()) flush();
      group.push(c);
    }
    flush();
  }

  suggestions.sort((a, b) => a.start.getTime() - b.start.getTime());
  pickRecommended(suggestions, [...trainingDays], settings.perWeekMin, settings.perWeekMax);

  return { monday, coachRule, suggestions, confirmedCount: weekTrainings.length, eventDays };
}

/** Empfohlene zuerst (nach Datum), danach die übrigen nach Bewertung */
export function sortForDisplay(suggestions: Suggestion[]): Suggestion[] {
  const rec = suggestions.filter((s) => s.recommended).sort((a, b) => a.start.getTime() - b.start.getTime());
  const rest = suggestions
    .filter((s) => !s.recommended)
    .sort((a, b) => b.score - a.score || a.start.getTime() - b.start.getTime());
  return [...rec, ...rest];
}

/** Bewertung in Worten */
export function scoreLabel(score: number): string {
  if (score >= 85) return "Sehr gut";
  if (score >= 60) return "Gut";
  return "Möglich";
}
