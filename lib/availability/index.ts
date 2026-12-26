import { addDays, formatVienna, viennaToUtc } from "@/lib/time";

/**
 * Verfügbarkeitslogik (rein, ohne Datenbank, automatisch getestet).
 *
 * Grundregeln:
 * - Zeitfenster sind halboffene Intervalle [Beginn, Ende) als echte Zeitpunkte.
 * - Nicht eingetragene Zeit zählt als NICHT verfügbar.
 * - Ein Tag ist „eingetragen“, sobald es irgendeinen Eintrag gibt, der ihn
 *   berührt (verfügbar oder ausdrücklich nicht verfügbar).
 */

export type AvailabilityStatus = "available" | "unavailable";

export interface AvailabilityRow {
  profileId: string;
  start: Date;
  end: Date;
  status: AvailabilityStatus;
  /** Aus einer wiederkehrenden Regel erzeugt */
  ruleId: string | null;
}

export interface Interval {
  start: Date;
  end: Date;
}

export type DayState = "open" | "available" | "unavailable";

export interface DayEntry {
  date: string;
  state: DayState;
  /** Verfügbare Zeitfenster, auf den Tag zugeschnitten, sortiert und zusammengefasst */
  windows: Interval[];
  /** Mindestens ein Fenster stammt aus einer Regel */
  fromRule: boolean;
}

export interface MemberInfo {
  id: string;
  displayName: string;
  memberType: "schnalzer" | "coach";
}

const MINUTE = 60_000;

/** Ganzer Kalendertag in Wiener Zeit: 00:00 bis 00:00 des Folgetags (23 oder 25 Std. bei Zeitumstellung) */
export function dayRange(date: string): Interval {
  return { start: viennaToUtc(date, "00:00"), end: viennaToUtc(addDays(date, 1), "00:00") };
}

/** Uhrzeit "HH:MM" in Minuten seit Mitternacht */
export function timeToMinutes(time: string): number {
  const [h, m] = time.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

export function minutesToTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Überlappende oder aneinander grenzende Intervalle zusammenfassen */
export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list
    .filter((i) => i.end.getTime() > i.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.start.getTime() <= last.end.getTime()) {
      if (i.end.getTime() > last.end.getTime()) last.end = new Date(i.end);
    } else {
      out.push({ start: new Date(i.start), end: new Date(i.end) });
    }
  }
  return out;
}

function clip(i: Interval, range: Interval): Interval | null {
  const s = Math.max(i.start.getTime(), range.start.getTime());
  const e = Math.min(i.end.getTime(), range.end.getTime());
  return e > s ? { start: new Date(s), end: new Date(e) } : null;
}

/** Zustand eines Mitglieds an einem Tag */
export function dayEntry(rows: AvailabilityRow[], profileId: string, date: string): DayEntry {
  const range = dayRange(date);
  const own = rows.filter((r) => r.profileId === profileId && clip(r, range));
  const available = own.filter((r) => r.status === "available");
  const windows = mergeIntervals(available.map((r) => clip(r, range)!));
  const state: DayState = own.length === 0 ? "open" : windows.length > 0 ? "available" : "unavailable";
  return { date, state, windows, fromRule: available.some((r) => r.ruleId !== null) };
}

/** Die 7 Tage einer Woche ab Montag */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Alle Tage des Kalenderrasters eines Monats (beginnt am Montag, endet am Sonntag) */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`;
  const isoDow = ((new Date(`${first}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const start = addDays(first, 1 - isoDow);
  const days: string[] = [];
  for (let d = start; days.length % 7 !== 0 || d.slice(0, 7) <= month; d = addDays(d, 1)) days.push(d);
  return days;
}

/** "18:00–21:30" */
export function formatWindow(i: Interval): string {
  const end = formatVienna(i.end, "HH:mm");
  return `${formatVienna(i.start, "HH:mm")}–${end === "00:00" ? "24:00" : end}`;
}

// ---------------------------------------------------------------------
// Raster zum Antippen: ein Tag wird in gleich große Kästchen geteilt
// ---------------------------------------------------------------------

export interface GridSpec {
  /** "08:00" */
  from: string;
  /** "22:00" */
  to: string;
  stepMin: number;
}

/** Startzeiten aller Kästchen, z. B. ["08:00", "08:30", …] */
export function gridSlots(spec: GridSpec): string[] {
  const slots: string[] = [];
  for (let m = timeToMinutes(spec.from); m + spec.stepMin <= timeToMinutes(spec.to); m += spec.stepMin) {
    slots.push(minutesToTime(m));
  }
  return slots;
}

/** Welche Kästchen sind durch die Zeitfenster vollständig abgedeckt? */
export function windowsToSlots(date: string, windows: Interval[], spec: GridSpec): string[] {
  return gridSlots(spec).filter((slot) => {
    const s = viennaToUtc(date, slot).getTime();
    const e = s + spec.stepMin * MINUTE;
    return windows.some((w) => w.start.getTime() <= s && w.end.getTime() >= e);
  });
}

/**
 * Was geht verloren, wenn man die Zeitfenster eines Tages nur als Kästchen speichert?
 * - partial: Zeiten innerhalb des Rasters, die kein ganzes Kästchen füllen (z. B. ab 18:15)
 * - outside: Zeiten vor oder nach dem Raster, z. B. bis 22 Uhr eingetragen,
 *   bevor das späteste Ende in den Einstellungen auf 21 Uhr gesetzt wurde
 */
export function gridLoss(date: string, windows: Interval[], spec: GridSpec): { partial: boolean; outside: boolean } {
  const slots = gridSlots(spec);
  if (slots.length === 0) return { partial: false, outside: windows.length > 0 };
  const step = spec.stepMin * MINUTE;
  const range = {
    start: viennaToUtc(date, slots[0]),
    end: new Date(viennaToUtc(date, slots[slots.length - 1]).getTime() + step),
  };
  const inside = windows.map((w) => clip(w, range)).filter((w) => w !== null);
  const length = (list: Interval[]) => list.reduce((sum, w) => sum + w.end.getTime() - w.start.getTime(), 0);
  return {
    partial: windowsToSlots(date, windows, spec).length * step < length(inside),
    outside: length(inside) < length(windows),
  };
}

/**
 * Beginnzeiten für die Schnellauswahl „Ab 18 Uhr“ (jeweils bis zum Ende des Rasters).
 * Nur Zeiten, nach denen sich bis zum spätesten Ende noch ein ganzes Training ausgeht.
 */
export function eveningStarts(spec: GridSpec, durationMin: number): string[] {
  return ["17:00", "18:00", "19:00"].filter(
    (t) =>
      timeToMinutes(t) > timeToMinutes(spec.from) && timeToMinutes(t) + durationMin <= timeToMinutes(spec.to),
  );
}

/** Markierte Kästchen → zusammenhängende Zeitfenster */
export function slotsToWindows(date: string, slots: string[], stepMin: number): Interval[] {
  return mergeIntervals(
    slots.map((slot) => {
      const start = viennaToUtc(date, slot);
      return { start, end: new Date(start.getTime() + stepMin * MINUTE) };
    }),
  );
}

/** Zeitfenster eines Tages auf einen anderen Tag übertragen (gleiche Uhrzeit, auch über die Zeitumstellung) */
export function shiftWindowsToDate(windows: Interval[], fromDate: string, toDate: string): Interval[] {
  const dayStart = dayRange(fromDate).start.getTime();
  return windows.map((w) => {
    const conv = (d: Date) => {
      const days = Math.floor((d.getTime() - dayStart) / 86_400_000 + 1e-9);
      const local = formatVienna(d, "HH:mm");
      return viennaToUtc(addDays(toDate, days), local);
    };
    return { start: conv(w.start), end: conv(w.end) };
  });
}

/** Alle Einträge (auch „nicht verfügbar“) einer Woche um n Wochen verschieben, auf die Zielwoche zugeschnitten */
export function shiftRowsByWeeks(
  rows: { start: Date; end: Date; status: AvailabilityStatus }[],
  weeks: number,
  targetMonday: string,
): { start: Date; end: Date; status: AvailabilityStatus }[] {
  const target = { start: dayRange(targetMonday).start, end: dayRange(addDays(targetMonday, 6)).end };
  const move = (d: Date) => {
    const date = formatVienna(d, "yyyy-MM-dd");
    return viennaToUtc(addDays(date, weeks * 7), formatVienna(d, "HH:mm"));
  };
  return rows
    .map((r) => ({ ...clip({ start: move(r.start), end: move(r.end) }, target), status: r.status }))
    .filter((r): r is { start: Date; end: Date; status: AvailabilityStatus } => !!r.start && !!r.end);
}

// ---------------------------------------------------------------------
// Gruppenübersicht
// ---------------------------------------------------------------------

export interface CoverageSlot {
  /** "18:00" */
  time: string;
  start: Date;
  end: Date;
  schnalzer: string[];
  coach: string[];
}

/** Wer ist in welchem Zeitabschnitt eines Tages verfügbar? */
export function dayCoverage(
  rows: AvailabilityRow[],
  members: MemberInfo[],
  date: string,
  spec: GridSpec,
): CoverageSlot[] {
  const byMember = new Map<string, Interval[]>();
  for (const m of members) byMember.set(m.id, dayEntry(rows, m.id, date).windows);
  return gridSlots(spec).map((time) => {
    const start = viennaToUtc(date, time);
    const end = new Date(start.getTime() + spec.stepMin * MINUTE);
    const free = members.filter((m) =>
      (byMember.get(m.id) ?? []).some((w) => w.start.getTime() <= start.getTime() && w.end.getTime() >= end.getTime()),
    );
    return {
      time,
      start,
      end,
      schnalzer: free.filter((m) => m.memberType === "schnalzer").map((m) => m.id),
      coach: free.filter((m) => m.memberType === "coach").map((m) => m.id),
    };
  });
}

export interface PossibleWindow extends Interval {
  withCoach: boolean;
  /** Wie viele Schnalzer mindestens über den ganzen Zeitraum können */
  minSchnalzer: number;
  maxSchnalzer: number;
}

function runs(slots: CoverageSlot[], ok: (s: CoverageSlot) => boolean): CoverageSlot[][] {
  const out: CoverageSlot[][] = [];
  let cur: CoverageSlot[] = [];
  for (const s of slots) {
    const contiguous = cur.length === 0 || cur[cur.length - 1].end.getTime() === s.start.getTime();
    if (ok(s) && contiguous) cur.push(s);
    else {
      if (cur.length) out.push(cur);
      cur = ok(s) ? [s] : [];
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

/**
 * Zeiträume, in denen genug Schnalzer durchgehend für eine ganze
 * Trainingsdauer können. Zeiträume mit Coach zuerst; ein Zeitraum ohne
 * Coach wird nur gezeigt, wenn darin kein passender Zeitraum mit Coach liegt.
 * (Die eigentlichen Vorschläge mit Wochenregel und Bewertung kommen in Phase 4.)
 */
export function possibleWindows(slots: CoverageSlot[], minSchnalzer: number, durationMin: number): PossibleWindow[] {
  const long = (r: CoverageSlot[]) => r[r.length - 1].end.getTime() - r[0].start.getTime() >= durationMin * MINUTE;
  const toWindow = (r: CoverageSlot[], withCoach: boolean): PossibleWindow => ({
    start: r[0].start,
    end: r[r.length - 1].end,
    withCoach,
    minSchnalzer: Math.min(...r.map((s) => s.schnalzer.length)),
    maxSchnalzer: Math.max(...r.map((s) => s.schnalzer.length)),
  });
  const enough = (s: CoverageSlot) => s.schnalzer.length >= minSchnalzer;
  const withCoach = runs(slots, (s) => enough(s) && s.coach.length > 0).filter(long).map((r) => toWindow(r, true));
  const without = runs(slots, enough)
    .filter(long)
    .filter((r) => !withCoach.some((w) => w.start >= r[0].start && w.end <= r[r.length - 1].end))
    .map((r) => toWindow(r, false));
  return [...withCoach, ...without].sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Berührt das Intervall den Kalendertag? */
export function onDay<T extends Interval>(items: T[], date: string): T[] {
  const r = dayRange(date);
  return items.filter((i) => i.start.getTime() < r.end.getTime() && i.end.getTime() > r.start.getTime());
}
