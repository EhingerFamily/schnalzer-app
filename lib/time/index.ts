import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { de } from "date-fns/locale";

/** Alle Anzeigen der App erfolgen in dieser Zeitzone. Gespeichert wird in UTC. */
export const APP_TIME_ZONE = "Europe/Vienna";

/**
 * Wandelt Datum + Uhrzeit in Wiener Ortszeit in einen echten Zeitpunkt um.
 * Sommer- und Winterzeit werden automatisch berücksichtigt.
 * Beispiel: viennaToUtc("2027-01-05", "18:00") → 2027-01-05T17:00:00Z
 */
export function viennaToUtc(date: string, time: string): Date {
  return fromZonedTime(`${date}T${time}:00`, APP_TIME_ZONE);
}

/** Formatiert einen Zeitpunkt für die Anzeige in Wiener Zeit, auf Deutsch. */
export function formatVienna(value: Date | string, pattern: string): string {
  return formatInTimeZone(value, APP_TIME_ZONE, pattern, { locale: de });
}

/** Heutiges Datum in Wien als "YYYY-MM-DD". */
export function todayInVienna(now: Date = new Date()): string {
  return formatInTimeZone(now, APP_TIME_ZONE, "yyyy-MM-dd");
}

/** Formatiert einen Kalendertag ("YYYY-MM-DD") z. B. als "So., 24. Jänner 2027". */
export function formatDay(date: string, pattern = "EEE, d. MMMM yyyy"): string {
  return formatVienna(viennaToUtc(date, "12:00"), pattern).replace("Januar", "Jänner").replace("Jan.", "Jän.");
}

/** Kalendertag ("YYYY-MM-DD") plus n Tage */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Montag der Kalenderwoche (ISO, Montag bis Sonntag), zu der der Tag gehört */
export function mondayOf(date: string): string {
  const isoDow = ((new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7) + 1; // 1 = Montag
  return addDays(date, 1 - isoDow);
}

/** Beginn und Ende einer Woche als echte Zeitpunkte (Montag 00:00 bis nächster Montag 00:00, Wiener Zeit) */
export function weekRange(monday: string): { start: Date; end: Date } {
  return { start: viennaToUtc(monday, "00:00"), end: viennaToUtc(addDays(monday, 7), "00:00") };
}

/** Aktueller Zeitpunkt in Millisekunden (für Server-Seiten, die pro Anfrage frisch erzeugt werden) */
export function nowMs(): number {
  return Date.now();
}
