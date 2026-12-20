import { addDays, viennaToUtc } from "@/lib/time";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface EventTimeInput {
  date: string;
  allDay: boolean;
  start: string;
  end: string;
}

/**
 * Prüft Datum und Uhrzeit einer Veranstaltung (Wiener Zeit) und liefert
 * das Zeitintervall in UTC. Ganztägig = 00:00 bis 00:00 des Folgetags.
 * Eine Veranstaltung liegt immer an einem Tag.
 */
export function eventPeriod(input: EventTimeInput): { start: Date; end: Date } | { error: string } {
  const { date, allDay, start, end } = input;
  if (!DATE.test(date) || Number.isNaN(Date.parse(date))) return { error: "Bitte ein gültiges Datum angeben." };
  if (allDay) return { start: viennaToUtc(date, "00:00"), end: viennaToUtc(addDays(date, 1), "00:00") };
  if (!TIME.test(start)) return { error: "Bitte die Beginnzeit angeben." };
  if (!TIME.test(end)) return { error: "Bitte die Endzeit angeben." };
  if (end <= start) return { error: "Das Ende muss nach dem Beginn liegen." };
  return { start: viennaToUtc(date, start), end: viennaToUtc(date, end) };
}

/** Intervall als Postgres-tstzrange-Text */
export function toRange(p: { start: Date; end: Date }): string {
  return `[${p.start.toISOString()},${p.end.toISOString()})`;
}
