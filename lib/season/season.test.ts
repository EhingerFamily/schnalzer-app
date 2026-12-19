import { describe, expect, it } from "vitest";
import { easterSunday, faschingssonntag, seasonDates, seasonStartYearFor } from "./index";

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
