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
