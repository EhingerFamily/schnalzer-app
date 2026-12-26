import { describe, expect, it } from "vitest";
import { viennaToUtc } from "@/lib/time";
import {
  dayCoverage,
  dayEntry,
  dayRange,
  eveningStarts,
  formatWindow,
  gridLoss,
  gridSlots,
  mergeIntervals,
  monthGrid,
  possibleWindows,
  shiftRowsByWeeks,
  shiftWindowsToDate,
  slotsToWindows,
  windowsToSlots,
  type AvailabilityRow,
  type MemberInfo,
} from ".";

const at = (date: string, time: string) => viennaToUtc(date, time);
const row = (profileId: string, date: string, from: string, to: string, status: "available" | "unavailable" = "available"): AvailabilityRow => ({
  profileId,
  start: at(date, from),
  end: at(date, to),
  status,
  ruleId: null,
});
const spec = { from: "08:00", to: "22:00", stepMin: 30 };

describe("dayEntry", () => {
  it("nicht eingetragen = offen, nicht verfügbar", () => {
    expect(dayEntry([], "a", "2027-01-05").state).toBe("open");
  });

  it("fasst Fenster zusammen und schneidet auf den Tag zu", () => {
    const rows = [row("a", "2027-01-05", "18:00", "19:00"), row("a", "2027-01-05", "19:00", "21:00"), row("b", "2027-01-05", "08:00", "10:00")];
    const e = dayEntry(rows, "a", "2027-01-05");
    expect(e.state).toBe("available");
    expect(e.windows.map(formatWindow)).toEqual(["18:00–21:00"]);
  });

  it("mehrtägige Abwesenheit macht jeden Tag „nicht verfügbar“", () => {
    const vacation: AvailabilityRow = { profileId: "c", start: at("2027-01-04", "00:00"), end: at("2027-01-11", "00:00"), status: "unavailable", ruleId: null };
    expect(dayEntry([vacation], "c", "2027-01-07").state).toBe("unavailable");
    expect(dayEntry([vacation], "c", "2027-01-11").state).toBe("open");
  });
});

describe("Zeitumstellung", () => {
  it("der Tag der Sommerzeit-Umstellung hat 23 Stunden", () => {
    const r = dayRange("2027-03-28");
    expect((r.end.getTime() - r.start.getTime()) / 3_600_000).toBe(23);
  });

  it("Fenster behalten beim Übertragen ihre Uhrzeit", () => {
    const w = slotsToWindows("2027-03-27", ["18:00", "18:30"], 30);
    const moved = shiftWindowsToDate(w, "2027-03-27", "2027-03-29");
    expect(moved.map(formatWindow)).toEqual(["18:00–19:00"]);
    expect(moved[0].start.toISOString()).toBe("2027-03-29T16:00:00.000Z");
  });

  it("Woche kopieren über die Umstellung", () => {
    const rows = [{ start: at("2027-03-23", "18:00"), end: at("2027-03-23", "20:00"), status: "available" as const }];
    const moved = shiftRowsByWeeks(rows, 1, "2027-03-29");
    expect(moved.map(formatWindow)).toEqual(["18:00–20:00"]);
    expect(moved[0].start.toISOString()).toBe("2027-03-30T16:00:00.000Z");
  });
});

describe("Raster", () => {
  it("08:00–22:00 in halben Stunden = 28 Kästchen", () => {
    expect(gridSlots(spec)).toHaveLength(28);
  });

  it("Kästchen und Fenster lassen sich ineinander umrechnen", () => {
    const windows = slotsToWindows("2027-01-05", ["18:00", "18:30", "19:00", "20:30"], 30);
    expect(windows.map(formatWindow)).toEqual(["18:00–19:30", "20:30–21:00"]);
    expect(windowsToSlots("2027-01-05", windows, spec)).toEqual(["18:00", "18:30", "19:00", "20:30"]);
  });

  it("halb abgedeckte Kästchen zählen nicht", () => {
    expect(windowsToSlots("2027-01-05", [{ start: at("2027-01-05", "18:15"), end: at("2027-01-05", "19:00") }], spec)).toEqual(["18:30"]);
  });
});

describe("Raster und Einstellungen", () => {
  const d = "2027-01-02";
  const until21 = { ...spec, to: "21:00" };
  const w = (from: string, to: string) => [{ start: at(d, from), end: at(d, to) }];

  it("bis 22 Uhr eingetragen, Raster endet um 21 Uhr: außerhalb, aber nicht krumm", () => {
    expect(gridLoss(d, w("08:00", "22:00"), until21)).toEqual({ partial: false, outside: true });
  });

  it("18:15 passt nicht auf halbe Stunden", () => {
    expect(gridLoss(d, w("18:15", "21:00"), until21)).toEqual({ partial: true, outside: false });
  });

  it("passende Zeiten verlieren nichts", () => {
    expect(gridLoss(d, w("08:00", "21:00"), until21)).toEqual({ partial: false, outside: false });
    expect(gridLoss(d, [], until21)).toEqual({ partial: false, outside: false });
  });

  it("Schnellauswahl richtet sich nach dem spätesten Ende", () => {
    expect(eveningStarts(until21, 90)).toEqual(["17:00", "18:00", "19:00"]);
    expect(eveningStarts({ ...spec, to: "20:00" }, 90)).toEqual(["17:00", "18:00"]);
    expect(eveningStarts({ ...spec, to: "17:00" }, 90)).toEqual([]);
  });
});

describe("Monatsraster", () => {
  it("Jänner 2027 beginnt am Montag 28.12. und endet am Sonntag 31.01.", () => {
    const g = monthGrid("2027-01");
    expect(g[0]).toBe("2026-12-28");
    expect(g[g.length - 1]).toBe("2027-01-31");
    expect(g.length % 7).toBe(0);
  });
});

describe("Gruppenübersicht", () => {
  const members: MemberInfo[] = [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `s${i + 1}`, displayName: `S${i + 1}`, memberType: "schnalzer" as const })),
    { id: "coach", displayName: "Coach", memberType: "coach" },
  ];
  const d = "2027-01-05";

  it("Beispiel aus der Anweisung: 18–21, 18:30–20, 19–22 → kein 90-Minuten-Fenster", () => {
    const rows = [row("s1", d, "18:00", "21:00"), row("s2", d, "18:30", "20:00"), row("s3", d, "19:00", "22:00")];
    const cov = dayCoverage(rows, members, d, { ...spec, stepMin: 15 });
    expect(possibleWindows(cov, 3, 90)).toEqual([]);
    expect(possibleWindows(cov, 3, 60).map(formatWindow)).toEqual(["19:00–20:00"]);
  });

  it("9 Schnalzer + Coach → Fenster mit Coach", () => {
    const rows = [
      ...members.slice(0, 9).map((m) => row(m.id, d, "18:00", "21:00")),
      row("coach", d, "19:00", "21:00"),
    ];
    const w = possibleWindows(dayCoverage(rows, members, d, spec), 9, 90);
    expect(w.map((x) => [formatWindow(x), x.withCoach, x.minSchnalzer])).toEqual([["19:00–21:00", true, 9]]);
  });

  it("ohne Coach nur, wenn darin kein Fenster mit Coach liegt", () => {
    const rows = [...members.slice(0, 9).map((m) => row(m.id, d, "18:00", "21:00")), row("coach", d, "18:00", "19:00")];
    const w = possibleWindows(dayCoverage(rows, members, d, spec), 9, 90);
    expect(w.map((x) => [formatWindow(x), x.withCoach])).toEqual([["18:00–21:00", false]]);
  });

  it("8 Schnalzer reichen nicht", () => {
    const rows = members.slice(0, 8).map((m) => row(m.id, d, "18:00", "21:00"));
    expect(possibleWindows(dayCoverage(rows, members, d, spec), 9, 90)).toEqual([]);
  });

  it("„nicht verfügbar“ zählt nie mit", () => {
    const rows = members.slice(0, 10).map((m) => row(m.id, d, "18:00", "21:00", "unavailable"));
    expect(dayCoverage(rows, members, d, spec).every((s) => s.schnalzer.length === 0)).toBe(true);
  });
});

describe("mergeIntervals", () => {
  it("lässt getrennte Fenster getrennt", () => {
    const m = mergeIntervals([
      { start: at("2027-01-05", "20:00"), end: at("2027-01-05", "21:00") },
      { start: at("2027-01-05", "10:00"), end: at("2027-01-05", "11:00") },
    ]);
    expect(m.map(formatWindow)).toEqual(["10:00–11:00", "20:00–21:00"]);
  });
});
