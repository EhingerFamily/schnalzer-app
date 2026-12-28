import { describe, expect, it } from "vitest";
import type { AvailabilityRow, MemberInfo } from "@/lib/availability";
import { formatVienna, viennaToUtc } from "@/lib/time";
import { applyCurrentCoach, evaluateTraining, planWeek, scoreCandidate, sortForDisplay, startTimesOfDay, type SchedulingInput } from ".";

// Woche 4.–10. Jänner 2027 (Mo–So)
const MONDAY = "2027-01-04";
const at = (date: string, time: string) => viennaToUtc(date, time);
const fmt = (d: Date) => formatVienna(d, "EEE HH:mm");

const schnalzer: MemberInfo[] = Array.from({ length: 10 }, (_, i) => ({
  id: `s${i + 1}`,
  displayName: `Schnalzer ${i + 1}`,
  memberType: "schnalzer" as const,
}));
const coach: MemberInfo = { id: "c", displayName: "Coach", memberType: "coach" };
const members = [...schnalzer, coach];

const row = (profileId: string, date: string, from: string, to: string, status: "available" | "unavailable" = "available"): AvailabilityRow => ({
  profileId,
  start: at(date, from),
  end: at(date, to),
  status,
  ruleId: null,
});
/** Die ersten n Schnalzer sind an dem Tag von–bis verfügbar */
const crew = (n: number, date: string, from: string, to: string) => schnalzer.slice(0, n).map((m) => row(m.id, date, from, to));

const settings = {
  durationMin: 90,
  minSchnalzer: 9,
  stepMin: 15,
  earliestStart: "08:00",
  latestEnd: "22:00",
  perWeekMin: 2,
  perWeekMax: 3,
};

function plan(rows: AvailabilityRow[], extra: Partial<SchedulingInput> = {}) {
  return planWeek({
    monday: MONDAY,
    members,
    rows,
    events: [],
    trainings: [],
    settings,
    now: at("2027-01-01", "12:00"),
    ...extra,
  });
}

describe("echte Zeitintervalle", () => {
  it("Beispiel aus der Anweisung: 18–21, 18:30–20, 19–22 ergibt KEIN 90-Minuten-Training", () => {
    const rows = [
      ...schnalzer.slice(0, 7).map((m) => row(m.id, "2027-01-05", "17:00", "22:00")),
      row("s8", "2027-01-05", "18:00", "21:00"),
      row("s9", "2027-01-05", "18:30", "20:00"),
      row("s10", "2027-01-05", "19:00", "22:00"),
    ];
    // s8, s9, s10 gemeinsam nur 19:00–20:00 → nie alle 10 für 90 Minuten
    const c = evaluateTraining(at("2027-01-05", "18:30"), 90, members, rows);
    expect(c.schnalzer).not.toContain("s10");
    const p = plan(rows);
    expect(p.suggestions).toHaveLength(1);
    // 18:30 geht ohne s10, ab 19:00 ohne s9, bei 18:45 fehlen beide
    expect(p.suggestions[0].startTimes).toEqual(["18:30", "19:00", "19:15", "19:30"]);
    expect(p.suggestions[0].schnalzer).toHaveLength(9);
    expect(evaluateTraining(at("2027-01-05", "18:45"), 90, members, rows).schnalzer).toHaveLength(8);
  });

  it("Fenster, die aneinander grenzen, zählen als durchgehend", () => {
    const rows = [...crew(9, "2027-01-05", "18:00", "19:00"), ...crew(9, "2027-01-05", "19:00", "19:30"), row("c", "2027-01-05", "18:00", "19:30")];
    const p = plan(rows);
    expect(p.suggestions).toHaveLength(1);
    expect(fmt(p.suggestions[0].start)).toBe("Di. 18:00");
  });

  it("nicht eingetragen zählt nicht als verfügbar", () => {
    expect(plan(crew(8, "2027-01-05", "18:00", "21:00")).coachRule).toBe("none");
  });

  it("„nicht verfügbar“-Einträge zählen nicht", () => {
    const rows = [...crew(8, "2027-01-05", "18:00", "21:00"), row("s9", "2027-01-05", "00:00", "23:59", "unavailable")];
    expect(plan(rows).suggestions).toHaveLength(0);
  });
});

describe("Mindestbesetzung", () => {
  it("braucht mindestens 9 Schnalzer, der Coach zählt nicht mit", () => {
    const rows = [...crew(8, "2027-01-05", "18:00", "21:00"), row("c", "2027-01-05", "18:00", "21:00")];
    expect(plan(rows).suggestions).toHaveLength(0);
  });

  it("respektiert eine geänderte Mindestanzahl und Dauer", () => {
    const rows = crew(8, "2027-01-05", "18:00", "19:00");
    const p = plan(rows, { settings: { ...settings, minSchnalzer: 8, durationMin: 60 } });
    expect(p.suggestions.map((s) => fmt(s.start))).toEqual(["Di. 18:00"]);
  });
});

describe("Coach-Wochenregel", () => {
  it("mit Coach vorhanden: Termine ohne Coach fallen in der ganzen Woche weg", () => {
    const rows = [
      ...crew(10, "2027-01-05", "18:00", "21:00"), // Di ohne Coach, sogar 10
      ...crew(9, "2027-01-07", "18:00", "19:30"), // Do mit Coach, nur 9
      row("c", "2027-01-07", "18:00", "19:30"),
    ];
    const p = plan(rows);
    expect(p.coachRule).toBe("with-coach");
    expect(p.suggestions.map((s) => fmt(s.start))).toEqual(["Do. 18:00"]);
    expect(p.suggestions.every((s) => s.withCoach)).toBe(true);
  });

  it("ohne Coach-Termin in der Woche: Termine ohne Coach werden vorgeschlagen", () => {
    const rows = [...crew(10, "2027-01-05", "18:00", "21:00"), ...crew(9, "2027-01-07", "18:00", "19:30")];
    const p = plan(rows);
    expect(p.coachRule).toBe("without-coach");
    expect(p.suggestions.map((s) => fmt(s.start))).toEqual(["Di. 18:00", "Do. 18:00"]);
    expect(p.suggestions.every((s) => !s.withCoach)).toBe(true);
  });

  it("an einem Tag: nur der Teil mit Coach bleibt", () => {
    const rows = [...crew(10, "2027-01-05", "17:00", "22:00"), row("c", "2027-01-05", "19:00", "22:00")];
    const p = plan(rows);
    expect(p.suggestions).toHaveLength(1);
    expect(fmt(p.suggestions[0].windowStart)).toBe("Di. 19:00");
    expect(fmt(p.suggestions[0].windowEnd)).toBe("Di. 22:00");
  });

  it("bereits bestätigtes Training mit Coach zählt für die Wochenregel", () => {
    const rows = crew(10, "2027-01-08", "18:00", "21:00");
    const p = plan(rows, { trainings: [{ start: at("2027-01-05", "18:00"), end: at("2027-01-05", "19:30"), withCoach: true }] });
    expect(p.coachRule).toBe("with-coach");
    expect(p.suggestions).toHaveLength(0);
  });

  it("vergangene Möglichkeiten mit Coach zählen nicht mehr", () => {
    const rows = [
      ...crew(9, "2027-01-04", "18:00", "19:30"),
      row("c", "2027-01-04", "18:00", "19:30"),
      ...crew(9, "2027-01-08", "18:00", "19:30"),
    ];
    const p = plan(rows, { now: at("2027-01-05", "08:00") });
    expect(p.coachRule).toBe("without-coach");
    expect(p.suggestions.map((s) => fmt(s.start))).toEqual(["Fr. 18:00"]);
  });
});

describe("Sperren", () => {
  it("keine Vorschläge an Veranstaltungstagen (auch ganztägig)", () => {
    const rows = [...crew(10, "2027-01-05", "18:00", "21:00"), row("c", "2027-01-05", "18:00", "21:00")];
    const p = plan(rows, { events: [{ start: at("2027-01-05", "00:00"), end: at("2027-01-06", "00:00") }] });
    expect(p.suggestions).toHaveLength(0);
    expect(p.eventDays).toEqual(["2027-01-05"]);
  });

  it("ein Tag mit bestätigtem Training bekommt keinen zweiten Vorschlag", () => {
    const rows = [...crew(10, "2027-01-05", "08:00", "22:00"), row("c", "2027-01-05", "08:00", "22:00")];
    const p = plan(rows, { trainings: [{ start: at("2027-01-05", "18:00"), end: at("2027-01-05", "19:30"), withCoach: true }] });
    expect(p.suggestions).toHaveLength(0);
    expect(p.confirmedCount).toBe(1);
  });

  it("keine Vorschläge in der Vergangenheit", () => {
    const rows = [...crew(10, "2027-01-05", "08:00", "12:00"), row("c", "2027-01-05", "08:00", "12:00")];
    const p = plan(rows, { now: at("2027-01-05", "09:10") });
    expect(fmt(p.suggestions[0].windowStart)).toBe("Di. 09:15");
  });

  it("nur zwischen frühestem Beginn und spätestem Ende", () => {
    const rows = [...crew(10, "2027-01-05", "06:00", "23:59"), row("c", "2027-01-05", "06:00", "23:59")];
    const s = plan(rows).suggestions[0];
    expect(fmt(s.windowStart)).toBe("Di. 08:00");
    expect(fmt(s.windowEnd)).toBe("Di. 22:00");
    expect(s.startTimes[s.startTimes.length - 1]).toBe("20:30");
  });
});

describe("Vorschläge bündeln und bewerten", () => {
  it("ein zusammenhängender Zeitraum ergibt genau einen Vorschlag mit allen Startzeiten", () => {
    const rows = [...crew(10, "2027-01-05", "18:00", "21:00"), row("c", "2027-01-05", "18:00", "21:00")];
    const s = plan(rows).suggestions;
    expect(s).toHaveLength(1);
    expect(s[0].startTimes).toEqual(["18:00", "18:15", "18:30", "18:45", "19:00", "19:15", "19:30"]);
  });

  it("zwei getrennte Zeiträume am selben Tag ergeben zwei Vorschläge", () => {
    const rows = [
      ...crew(10, "2027-01-09", "09:00", "11:00"),
      ...crew(10, "2027-01-09", "17:00", "19:00"),
      row("c", "2027-01-09", "08:00", "20:00"),
    ];
    expect(plan(rows).suggestions.map((s) => fmt(s.start))).toEqual(["Sa. 09:00", "Sa. 17:00"]);
  });

  it("empfiehlt die Startzeit mit den meisten Schnalzern", () => {
    const rows = [
      ...crew(9, "2027-01-05", "18:00", "21:00"),
      row("s10", "2027-01-05", "19:00", "21:00"),
      row("c", "2027-01-05", "18:00", "21:00"),
    ];
    const s = plan(rows).suggestions[0];
    expect(fmt(s.start)).toBe("Di. 19:00");
    expect(s.schnalzer).toHaveLength(10);
    expect(s.missing).toEqual([]);
    expect(fmt(s.windowStart)).toBe("Di. 18:00");
  });

  it("nennt, wer fehlt", () => {
    const rows = [...crew(9, "2027-01-05", "18:00", "19:30"), row("c", "2027-01-05", "18:00", "19:30")];
    expect(plan(rows).suggestions[0].missing).toEqual(["s10"]);
  });

  it("Bewertung: alle + Coach + Spielraum = 100, 9 ohne Coach ohne Spielraum = 30", () => {
    expect(scoreCandidate({ schnalzer: 10, withCoach: true, spareMin: 90 }, 10, 9)).toBe(100);
    expect(scoreCandidate({ schnalzer: 9, withCoach: false, spareMin: 0 }, 10, 9)).toBe(30);
    expect(scoreCandidate({ schnalzer: 9, withCoach: true, spareMin: 30 }, 10, 9)).toBe(65);
  });
});

describe("Empfehlung: 2–3 Trainings, gleichmäßig verteilt", () => {
  const everyDay = (days: string[]) =>
    days.flatMap((d) => [...crew(10, d, "18:00", "21:00"), row("c", d, "18:00", "21:00")]);
  const week = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10"];

  it("bei freier Wahl drei Tage mit mindestens einem freien Tag dazwischen", () => {
    const rec = plan(everyDay(week)).suggestions.filter((s) => s.recommended);
    expect(rec.map((s) => s.date)).toEqual(["2027-01-04", "2027-01-07", "2027-01-10"]);
  });

  it("nur aufeinanderfolgende Tage: zwei Empfehlungen, kein dritter direkt daneben", () => {
    const rec = plan(everyDay(["2027-01-05", "2027-01-06", "2027-01-07"])).suggestions.filter((s) => s.recommended);
    expect(rec.map((s) => s.date)).toEqual(["2027-01-05", "2027-01-07"]);
  });

  it("weniger als zwei Möglichkeiten: trotzdem alles anzeigen", () => {
    const p = plan(everyDay(["2027-01-06"]));
    expect(p.suggestions).toHaveLength(1);
    expect(p.suggestions[0].recommended).toBe(true);
  });

  it("bestätigte Trainings zählen zu den 2–3 Trainings", () => {
    const trainings = [
      { start: at("2027-01-04", "18:00"), end: at("2027-01-04", "19:30"), withCoach: true },
      { start: at("2027-01-06", "18:00"), end: at("2027-01-06", "19:30"), withCoach: true },
    ];
    const p = plan(everyDay(week), { trainings });
    const rec = p.suggestions.filter((s) => s.recommended);
    // Fr läge nur einen Tag hinter Mi, Sa hat mehr Abstand
    expect(rec.map((s) => s.date)).toEqual(["2027-01-09"]);
  });

  it("Anzeige: Empfohlene zuerst, dann nach Bewertung", () => {
    const rows = [
      ...everyDay(["2027-01-05", "2027-01-08"]),
      ...crew(9, "2027-01-06", "18:00", "19:30"),
      row("c", "2027-01-06", "18:00", "19:30"),
      ...everyDay(["2027-01-09"]),
    ];
    const sorted = sortForDisplay(plan(rows).suggestions);
    // Di und Fr (beste Bewertung, 3 Tage Abstand); Mi und Sa lägen direkt daneben
    expect(sorted.map((s) => `${s.date} ${s.recommended ? "E" : "-"} ${s.score}`)).toEqual([
      "2027-01-05 E 100",
      "2027-01-08 E 100",
      "2027-01-09 - 100",
      "2027-01-06 - 60",
    ]);
  });
});

describe("Zeitumstellung", () => {
  it("rechnet in Wiener Ortszeit auch in der Sommerzeit-Woche", () => {
    // 28. März 2027: Umstellung auf Sommerzeit
    const rows = [...crew(9, "2027-03-29", "18:00", "19:30"), row("c", "2027-03-29", "18:00", "19:30")];
    const p = planWeek({ monday: "2027-03-29", members, rows, events: [], trainings: [], settings, now: at("2027-03-01", "00:00") });
    expect(formatVienna(p.suggestions[0].start, "HH:mm")).toBe("18:00");
    expect(p.suggestions[0].start.toISOString()).toBe("2027-03-29T16:00:00.000Z");
  });
});

describe("startTimesOfDay", () => {
  it("letzter Beginn so, dass 90 Minuten vor 22:00 enden", () => {
    const t = startTimesOfDay(settings);
    expect(t[0]).toBe("08:00");
    expect(t[t.length - 1]).toBe("20:30");
  });
});

describe("Coach bei schon geplanten Trainings", () => {
  const training = (withCoach: boolean, status = "confirmed") => ({
    start: at("2027-01-09", "07:45"),
    end: at("2027-01-09", "09:15"),
    withCoach,
    status,
  });

  it("trägt der Coach seine Zeit nach dem Bestätigen ein, zählt er", () => {
    expect(applyCurrentCoach([training(false)], [row("c", "2027-01-09", "07:30", "12:00")])[0].withCoach).toBe(true);
  });

  it("kann der Coach nicht mehr oder nur einen Teil der Zeit, zählt er nicht", () => {
    expect(applyCurrentCoach([training(true)], [])[0].withCoach).toBe(false);
    expect(applyCurrentCoach([training(true)], [row("c", "2027-01-09", "08:00", "12:00")])[0].withCoach).toBe(false);
    expect(applyCurrentCoach([training(true)], [row("c", "2027-01-09", "07:00", "12:00", "unavailable")])[0].withCoach).toBe(false);
  });

  it("zwei Coaches ergänzen sich nicht zu einem", () => {
    const rows = [row("c", "2027-01-09", "07:30", "08:30"), row("c2", "2027-01-09", "08:30", "10:00")];
    expect(applyCurrentCoach([training(true)], rows)[0].withCoach).toBe(false);
  });

  it("abgeschlossene und abgesagte Trainings bleiben, wie sie gespeichert sind", () => {
    const list = [training(true, "completed"), training(false, "cancelled")];
    expect(applyCurrentCoach(list, [row("c", "2027-01-09", "07:30", "12:00")]).map((t) => t.withCoach)).toEqual([true, false]);
  });
});
