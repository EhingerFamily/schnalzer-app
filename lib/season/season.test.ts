import { describe, expect, it } from "vitest";
import { calculatedEventDay, easterSunday, faschingssonntag, relativeDays, seasonDates, seasonPhase, seasonStartYearFor } from "./index";
import { eventPeriod, toRange } from "./event-input";

describe("easterSunday", () => {
  it.each([
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2026, "2026-04-05"],
    [2027, "2027-03-28"],
    [2028, "2028-04-16"],
    [2029, "2029-04-01"],
    [2030, "2030-04-21"],
    [2038, "2038-04-25"], // spätester Termin im Testzeitraum
    [2285, "2285-03-22"], // frühestmöglicher Ostertermin
  ])("Ostern %i ist am %s", (year, expected) => {
    expect(easterSunday(year)).toBe(expected);
  });
});

describe("faschingssonntag", () => {
  it.each([
    [2027, "2027-02-07"],
    [2028, "2028-02-27"],
    [2029, "2029-02-11"],
  ])("Faschingssonntag %i ist am %s", (year, expected) => {
    expect(faschingssonntag(year)).toBe(expected);
  });
});

describe("seasonDates", () => {
  it("berechnet die Saison 2026/27 wie vorgegeben", () => {
    const s = seasonDates(2026);
    expect(s.label).toBe("2026/27");
    expect(s.seasonStart).toBe("2026-12-26");
    expect(s.silvester).toBe("2026-12-31");
    expect(s.silvesterTime).toBe("15:00");
    expect(s.gemeindeschnalzen).toBe("2027-01-24");
    expect(s.preisschnalzen).toBe("2027-01-31");
    expect(s.seasonEnd).toBe("2027-01-31");
  });

  it("Preis- und Gemeindeschnalzen sind immer Sonntage", () => {
    for (let year = 2020; year <= 2060; year++) {
      const s = seasonDates(year);
      expect(new Date(`${s.preisschnalzen}T12:00:00Z`).getUTCDay()).toBe(0);
      expect(new Date(`${s.gemeindeschnalzen}T12:00:00Z`).getUTCDay()).toBe(0);
    }
  });

  it("Gemeindeschnalzen liegt genau eine Woche vor dem Preisschnalzen", () => {
    const s = seasonDates(2027);
    expect(s.gemeindeschnalzen).toBe("2028-02-13");
    expect(s.preisschnalzen).toBe("2028-02-20");
  });

  it("über den Jahreswechsel und Monatsgrenzen korrekt", () => {
    // Ostern 2035 ist am 25.03. → Fasching 04.02. → Preis 28.01. → Gemeinde 21.01.
    const s = seasonDates(2034);
    expect(s.ostersonntag).toBe("2035-03-25");
    expect(s.preisschnalzen).toBe("2035-01-28");
    expect(s.gemeindeschnalzen).toBe("2035-01-21");
  });
});

describe("seasonStartYearFor", () => {
  it("ordnet Tage der richtigen Saison zu", () => {
    expect(seasonStartYearFor("2026-12-19")).toBe(2026);
    expect(seasonStartYearFor("2027-01-15")).toBe(2026);
    expect(seasonStartYearFor("2027-01-31")).toBe(2026);
    expect(seasonStartYearFor("2027-02-01")).toBe(2027);
  });
});

describe("seasonPhase", () => {
  const s = { starts_on: "2026-12-26", ends_on: "2027-01-31" };
  it("vor der Saison", () => {
    expect(seasonPhase(s, "2026-12-20")).toEqual({ kind: "before", daysToStart: 6 });
  });
  it("am ersten Tag", () => {
    expect(seasonPhase(s, "2026-12-26")).toEqual({ kind: "running", day: 1, totalDays: 37, daysToEnd: 36 });
  });
  it("am Preisschnalzen", () => {
    expect(seasonPhase(s, "2027-01-31")).toEqual({ kind: "running", day: 37, totalDays: 37, daysToEnd: 0 });
  });
  it("danach", () => {
    expect(seasonPhase(s, "2027-02-02")).toEqual({ kind: "over", daysSinceEnd: 2 });
  });
});

describe("calculatedEventDay", () => {
  it("liefert die festen Termine der Saison 2026/27", () => {
    expect(calculatedEventDay(2026, "silvester")).toBe("2026-12-31");
    expect(calculatedEventDay(2026, "gemeinde")).toBe("2027-01-24");
    expect(calculatedEventDay(2026, "preis")).toBe("2027-01-31");
    expect(calculatedEventDay(2026, "gaudi")).toBeNull();
  });
});

describe("relativeDays", () => {
  it.each([
    ["2026-12-20", "heute"],
    ["2026-12-21", "morgen"],
    ["2026-12-19", "gestern"],
    ["2026-12-31", "in 11 Tagen"],
    ["2026-12-10", "vor 10 Tagen"],
  ])("%s → %s", (day, text) => {
    expect(relativeDays("2026-12-20", day)).toBe(text);
  });
});

describe("eventPeriod", () => {
  it("ganztägig über die Zeitumstellung hinweg korrekt (Winterzeit)", () => {
    const p = eventPeriod({ date: "2027-01-24", allDay: true, start: "", end: "" });
    expect(p).toEqual({ start: new Date("2027-01-23T23:00:00Z"), end: new Date("2027-01-24T23:00:00Z") });
  });
  it("mit Uhrzeit in Wiener Zeit", () => {
    const p = eventPeriod({ date: "2027-01-16", allDay: false, start: "14:00", end: "17:00" });
    expect(p).toEqual({ start: new Date("2027-01-16T13:00:00Z"), end: new Date("2027-01-16T16:00:00Z") });
  });
  it("Sommerzeit wird berücksichtigt", () => {
    const p = eventPeriod({ date: "2027-07-01", allDay: false, start: "14:00", end: "15:00" });
    expect(p).toEqual({ start: new Date("2027-07-01T12:00:00Z"), end: new Date("2027-07-01T13:00:00Z") });
  });
  it("Ende vor Beginn ist ein Fehler", () => {
    expect(eventPeriod({ date: "2027-01-16", allDay: false, start: "17:00", end: "14:00" })).toHaveProperty("error");
  });
  it("ungültiges Datum ist ein Fehler", () => {
    expect(eventPeriod({ date: "16.01.2027", allDay: true, start: "", end: "" })).toHaveProperty("error");
  });
  it("toRange schreibt ein halboffenes Intervall", () => {
    expect(toRange({ start: new Date("2027-01-16T13:00:00Z"), end: new Date("2027-01-16T16:00:00Z") })).toBe(
      "[2027-01-16T13:00:00.000Z,2027-01-16T16:00:00.000Z)",
    );
  });
});
