import { describe, expect, it } from "vitest";
import { formatDay, formatVienna, todayInVienna, viennaToUtc } from "./index";

describe("viennaToUtc", () => {
  it("Winterzeit: Wien = UTC + 1", () => {
    expect(viennaToUtc("2027-01-05", "18:00").toISOString()).toBe("2027-01-05T17:00:00.000Z");
  });

  it("Sommerzeit: Wien = UTC + 2", () => {
    expect(viennaToUtc("2027-07-05", "18:00").toISOString()).toBe("2027-07-05T16:00:00.000Z");
  });
});

describe("Anzeige", () => {
  it("zeigt Zeitpunkte in Wiener Zeit", () => {
    expect(formatVienna("2026-12-31T14:00:00Z", "HH:mm")).toBe("15:00");
  });

  it("verwendet österreichisch Jänner", () => {
    expect(formatDay("2027-01-24")).toBe("So., 24. Jänner 2027");
  });

  it("todayInVienna wechselt um Mitternacht Wiener Zeit", () => {
    expect(todayInVienna(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12-31");
    expect(todayInVienna(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
  });
});

describe("Wochen", () => {
  it("findet den Montag der Woche", async () => {
    const { mondayOf } = await import("./index");
    expect(mondayOf("2026-12-19")).toBe("2026-12-14"); // Samstag
    expect(mondayOf("2026-12-21")).toBe("2026-12-21"); // Montag
    expect(mondayOf("2026-12-27")).toBe("2026-12-21"); // Sonntag
    expect(mondayOf("2027-01-01")).toBe("2026-12-28"); // über den Jahreswechsel
  });

  it("rechnet Wochengrenzen in Wiener Zeit, auch bei Zeitumstellung", async () => {
    const { weekRange, addDays } = await import("./index");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    const w = weekRange("2027-01-04");
    expect(w.start.toISOString()).toBe("2027-01-03T23:00:00.000Z");
    expect(w.end.toISOString()).toBe("2027-01-10T23:00:00.000Z");
    // Woche mit Umstellung auf Sommerzeit (28.03.2027)
    const s = weekRange("2027-03-22");
    expect((s.end.getTime() - s.start.getTime()) / 3_600_000).toBe(167);
  });
});
