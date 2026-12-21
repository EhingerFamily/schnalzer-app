import { describe, expect, it } from "vitest";
import { coachPresent, computeSeasonStats, currentSeasonId, defaultAttendance, percent, seasonOf, type StatAttendance, type StatMember, type StatTraining } from ".";

const coach: StatMember = { id: "c", displayName: "Georg Aigner", memberType: "coach", active: true };
const schnalzer: StatMember[] = Array.from({ length: 10 }, (_, i) => ({
  id: `s${i + 1}`,
  displayName: `Schnalzer ${String(i + 1).padStart(2, "0")}`,
  memberType: "schnalzer" as const,
  active: true,
}));
const members = [coach, ...schnalzer];

function training(id: string, day: number, status: StatTraining["status"], withCoach = true, minutes = 90): StatTraining {
  const start = new Date(Date.UTC(2027, 0, day, 17, 0));
  return { id, seasonId: "s26", start, end: new Date(start.getTime() + minutes * 60_000), status, withCoach };
}

function attend(trainingId: string, presentIds: string[], allIds = members.map((m) => m.id)): StatAttendance[] {
  return allIds.map((profileId) => ({ trainingId, profileId, present: presentIds.includes(profileId) }));
}

const now = new Date(Date.UTC(2027, 0, 20, 12));

describe("computeSeasonStats", () => {
  it("zählt abgeschlossen, abgesagt, offen und geplant getrennt", () => {
    const stats = computeSeasonStats(
      [
        training("a", 4, "completed"),
        training("b", 6, "completed", false),
        training("c", 8, "cancelled"),
        training("d", 11, "confirmed"), // vorbei, nicht abgeschlossen
        training("e", 25, "confirmed"), // kommt noch
      ],
      [],
      members,
      now,
    );
    expect(stats).toMatchObject({ completed: 2, cancelled: 1, open: 1, planned: 1, withCoach: 1, withoutCoach: 1, hours: 3 });
    expect(stats.avgRate).toBeNull();
    expect(stats.avgSchnalzer).toBeNull();
  });

  it("erfasste Anwesenheit schlägt die Planung beim Coach", () => {
    const t = training("a", 4, "completed", true);
    const noCoach = attend("a", ["s1", "s2"]);
    expect(coachPresent(t, noCoach, new Set(["c"]))).toBe(false);
    expect(coachPresent(t, [], new Set(["c"]))).toBe(true);
    const planned = training("b", 5, "completed", false);
    expect(coachPresent(planned, attend("b", ["c"]), new Set(["c"]))).toBe(true);
  });

  it("berechnet Teilnahmen pro Mitglied und durchschnittliche Beteiligung", () => {
    const all = schnalzer.map((s) => s.id);
    const nine = all.filter((id) => id !== "s10");
    const stats = computeSeasonStats(
      [training("a", 4, "completed"), training("b", 6, "completed"), training("c", 8, "completed")],
      [...attend("a", ["c", ...all]), ...attend("b", ["c", ...nine]), ...attend("c", nine)],
      members,
      now,
    );
    expect(stats.withAttendance).toBe(3);
    expect(stats.avgSchnalzer).toBe(9.3); // (10 + 9 + 9) / 3
    expect(stats.avgRate).toBeCloseTo((1 + 0.9 + 0.9) / 3);
    expect(stats.withCoach).toBe(2);
    const s10 = stats.members.find((m) => m.id === "s10")!;
    expect(s10).toMatchObject({ present: 1, recorded: 3 });
    expect(s10.rate).toBeCloseTo(1 / 3);
    // Coach zuerst, dann nach Teilnahmen
    expect(stats.members[0].id).toBe("c");
    expect(stats.members[stats.members.length - 1].id).toBe("s10");
  });

  it("ignoriert Anwesenheit von abgesagten Trainings", () => {
    const stats = computeSeasonStats(
      [training("a", 4, "cancelled")],
      attend("a", ["s1"]),
      members,
      now,
    );
    expect(stats.withAttendance).toBe(0);
    expect(stats.members.every((m) => m.recorded === 0)).toBe(true);
  });

  it("zeigt inaktive Mitglieder nur, wenn sie dabei waren", () => {
    const gone: StatMember = { id: "x", displayName: "Ausgeschieden", memberType: "schnalzer", active: false };
    const without = computeSeasonStats([training("a", 4, "completed")], [], [...members, gone], now);
    expect(without.members.some((m) => m.id === "x")).toBe(false);
    const withHim = computeSeasonStats(
      [training("a", 4, "completed")],
      [{ trainingId: "a", profileId: "x", present: true }],
      [...members, gone],
      now,
    );
    expect(withHim.members.some((m) => m.id === "x")).toBe(true);
  });
});

describe("defaultAttendance", () => {
  it("nimmt erfasste Werte, sonst die Verfügbarkeit", () => {
    expect(
      defaultAttendance(["a", "b", "c"], [{ trainingId: "t", profileId: "a", present: false }], ["a", "b"]),
    ).toEqual({ a: false, b: true, c: false });
    expect(defaultAttendance(["a", "b"], [], [])).toEqual({ a: true, b: true });
  });
});

describe("percent", () => {
  it("rundet auf ganze Prozent", () => {
    expect(percent(0.926)).toBe("93 %");
    expect(percent(null)).toBe("–");
  });
});

describe("seasonOf", () => {
  const seasons = [
    { id: "s26", label: "2026/27", startYear: 2026, startsOn: "2026-12-26", endsOn: "2027-01-31" },
    { id: "s25", label: "2025/26", startYear: 2025, startsOn: "2025-12-26", endsOn: "2026-02-08" },
  ];
  const day = (d: Date) => d.toISOString().slice(0, 10);
  it("nimmt die gespeicherte Saison, sonst das Datum", () => {
    expect(seasonOf({ seasonId: "x", start: new Date("2027-01-05T17:00:00Z") }, seasons, day)).toBe("x");
    expect(seasonOf({ seasonId: null, start: new Date("2027-01-05T17:00:00Z") }, seasons, day)).toBe("s26");
  });
  it("zählt Trainings kurz vor dem 26.12. zur kommenden Saison", () => {
    expect(seasonOf({ seasonId: null, start: new Date("2026-12-22T17:00:00Z") }, seasons, day)).toBe("s26");
    expect(seasonOf({ seasonId: null, start: new Date("2026-06-22T17:00:00Z") }, seasons, day)).toBeNull();
  });
});

describe("currentSeasonId", () => {
  const seasons = [
    { id: "s26", label: "2026/27", startYear: 2026, startsOn: "2026-12-26", endsOn: "2027-01-31" },
    { id: "s25", label: "2025/26", startYear: 2025, startsOn: "2025-12-26", endsOn: "2026-02-08" },
  ];
  it("nimmt kurz vor dem 26.12. schon die neue Saison", () => {
    expect(currentSeasonId(seasons, "2026-12-21")).toBe("s26");
    expect(currentSeasonId(seasons, "2026-01-10")).toBe("s25");
    expect(currentSeasonId(seasons, "2026-07-01")).toBe("s25");
  });
});
