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
