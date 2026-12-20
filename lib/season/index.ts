/**
 * Saisonkalender der Pass Anthering IV.
 *
 * Faschingssonntag   = Ostersonntag − 49 Tage
 * Preisschnalzen     = Sonntag vor dem Faschingssonntag (− 7 Tage)
 * Gemeindeschnalzen  = eine Woche vor dem Preisschnalzen (− 14 Tage)
 * Silvesterschnalzen = 31.12. um 15:00 Uhr
 * Saison             = 26.12. bis Preisschnalzen
 *
 * Alle Daten sind Kalendertage (ohne Uhrzeit) im Format "YYYY-MM-DD".
 * Dieselbe Rechnung steckt in der Datenbankfunktion public.create_season.
 */

export type IsoDate = `${number}-${number}-${number}`;

export interface SeasonDates {
  /** z. B. "2026/27" */
  label: string;
  /** Jahr, in dem die Saison am 26.12. beginnt */
  startYear: number;
  seasonStart: IsoDate;
  silvester: IsoDate;
  /** Uhrzeit des Silvesterschnalzens (Wiener Zeit) */
  silvesterTime: "15:00";
  gemeindeschnalzen: IsoDate;
  preisschnalzen: IsoDate;
  faschingssonntag: IsoDate;
  ostersonntag: IsoDate;
  /** letzter Tag der Saison = Preisschnalzen */
  seasonEnd: IsoDate;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function toIso(year: number, month: number, day: number): IsoDate {
  return `${year}-${pad(month)}-${pad(day)}` as IsoDate;
}

/** Rechnet mit reinen Kalendertagen (UTC), damit Sommerzeit keine Rolle spielt. */
function addDays(date: IsoDate, days: number): IsoDate {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return toIso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher). */
export function easterSunday(year: number): IsoDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return toIso(year, month, day);
}

/** Faschingssonntag eines Jahres (49 Tage vor Ostern). */
export function faschingssonntag(year: number): IsoDate {
  return addDays(easterSunday(year), -49);
}

/** Alle Termine der Saison, die am 26.12. von `startYear` beginnt. */
export function seasonDates(startYear: number): SeasonDates {
  const endYear = startYear + 1;
  const ostern = easterSunday(endYear);
  const fasching = addDays(ostern, -49);
  const preis = addDays(fasching, -7);
  const gemeinde = addDays(fasching, -14);
  return {
    label: `${startYear}/${pad(endYear % 100)}`,
    startYear,
    seasonStart: toIso(startYear, 12, 26),
    silvester: toIso(startYear, 12, 31),
    silvesterTime: "15:00",
    gemeindeschnalzen: gemeinde,
    preisschnalzen: preis,
    faschingssonntag: fasching,
    ostersonntag: ostern,
    seasonEnd: preis,
  };
}

/**
 * Welche Saison ist für ein Datum relevant?
 * Bis zum Preisschnalzen gilt die laufende Saison, danach schon die nächste.
 */
export function seasonStartYearFor(date: IsoDate): number {
  const year = Number(date.slice(0, 4));
  const previous = seasonDates(year - 1);
  return date <= previous.seasonEnd ? year - 1 : year;
}

/** Tage zwischen zwei Kalendertagen (positiv, wenn `to` später ist). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

export type SeasonPhase =
  | { kind: "before"; daysToStart: number }
  | { kind: "running"; day: number; totalDays: number; daysToEnd: number }
  | { kind: "over"; daysSinceEnd: number };

/** Wo steht eine Saison an einem Tag? Saisonbeginn und Preisschnalzen zählen beide als Saisontage. */
export function seasonPhase(season: { starts_on: string; ends_on: string }, today: string): SeasonPhase {
  if (today < season.starts_on) return { kind: "before", daysToStart: daysBetween(today, season.starts_on) };
  if (today > season.ends_on) return { kind: "over", daysSinceEnd: daysBetween(season.ends_on, today) };
  return {
    kind: "running",
    day: daysBetween(season.starts_on, today) + 1,
    totalDays: daysBetween(season.starts_on, season.ends_on) + 1,
    daysToEnd: daysBetween(today, season.ends_on),
  };
}

export type EventType = "silvester" | "gemeinde" | "preis" | "gaudi";

/** Bezeichnungen der Veranstaltungsarten */
export const EVENT_TYPES: Record<EventType, { title: string; short: string; rule: string }> = {
  silvester: { title: "Silvesterschnalzen", short: "Silvester", rule: "Jedes Jahr am 31. Dezember um 15:00 Uhr." },
  gemeinde: { title: "Gemeindeschnalzen", short: "Gemeinde", rule: "Eine Woche vor dem Preisschnalzen." },
  preis: { title: "Preisschnalzen", short: "Preis", rule: "Sonntag vor dem Faschingssonntag." },
  gaudi: { title: "Gaudischnalzen", short: "Gaudi", rule: "Wird individuell vereinbart." },
};

/** Automatisch berechneter Tag einer festen Veranstaltung (Gaudischnalzen hat keinen). */
export function calculatedEventDay(startYear: number, type: EventType): IsoDate | null {
  const s = seasonDates(startYear);
  if (type === "silvester") return s.silvester;
  if (type === "gemeinde") return s.gemeindeschnalzen;
  if (type === "preis") return s.preisschnalzen;
  return null;
}

/** „heute“, „morgen“, „in 5 Tagen“, „vor 3 Tagen“ */
export function relativeDays(today: string, day: string): string {
  const d = daysBetween(today, day);
  if (d === 0) return "heute";
  if (d === 1) return "morgen";
  if (d === -1) return "gestern";
  return d > 0 ? `in ${d} Tagen` : `vor ${-d} Tagen`;
}
