import { describe, expect, it } from "vitest";
import {
  announcementMessage,
  availabilityMissingMessage,
  eventUpcomingMessage,
  membersMissingAvailability,
  newSuggestionDays,
  shortSlot,
  suggestionsMessage,
  trainingCancelledMessage,
  trainingChangedMessage,
  trainingConfirmedMessage,
  trainingReminderMessage,
  weekInTrainingTime,
} from ".";

const start = new Date("2027-01-05T17:00:00Z"); // Di 18:00 Wiener Zeit
const end = new Date("2027-01-05T18:30:00Z");

describe("Texte", () => {
  it("zeigt Termine in Wiener Zeit", () => {
    expect(shortSlot(start, end)).toBe("Di, 5.1., 18:00–19:30 Uhr");
  });

  it("Training bestätigt, abgesagt, verschoben", () => {
    const t = { id: "t1", start, end, withCoach: false, location: "Stadl" };
    expect(trainingConfirmedMessage(t)).toMatchObject({
      type: "training_confirmed",
      body: "Di, 5.1., 18:00–19:30 Uhr (ohne Coach) · Stadl",
      url: "/trainings/t1",
    });
    expect(trainingCancelledMessage(t, "Schnee").body).toBe("Di, 5.1., 18:00–19:30 Uhr – Schnee");
    const later = { ...t, start: new Date("2027-01-05T18:00:00Z"), end: new Date("2027-01-05T19:30:00Z") };
    expect(trainingChangedMessage({ start, end }, later)).toMatchObject({
      title: "Training verschoben",
      body: "Neu: Di, 5.1., 19:00–20:30 Uhr (statt Di, 5.1., 18:00–19:30 Uhr)",
    });
    expect(trainingChangedMessage({ start, end }, t).title).toBe("Training: Hinweis geändert");
  });

  it("Erinnerung vor dem Training", () => {
    const t = { id: "t1", start, end, withCoach: true, location: "Schnalzerwiese" };
    expect(trainingReminderMessage(t, new Date("2027-01-05T16:30:02Z"))).toMatchObject({
      type: "training_reminder",
      title: "Training in 30 Minuten",
      body: "18:00–19:30 Uhr · Schnalzerwiese",
      url: "/trainings/t1",
    });
    expect(trainingReminderMessage({ ...t, withCoach: false }, new Date("2027-01-05T16:59:30Z"))).toMatchObject({
      title: "Training in 1 Minute",
      body: "18:00–19:30 Uhr (ohne Coach) · Schnalzerwiese",
    });
  });

  it("kürzt lange Mitteilungen", () => {
    const m = announcementMessage({ id: "a", title: "Jause", body: "x".repeat(300), author: "Georg" });
    expect(m.body.length).toBeLessThan(150);
    expect(m.body.startsWith("Georg: x")).toBe(true);
  });

  it("Vorschläge, Erinnerung, Veranstaltung", () => {
    expect(suggestionsMessage("2027-01-04", [{ start, end }]).title).toBe("Neuer Terminvorschlag");
    expect(suggestionsMessage("2027-01-04", [{ start, end }, { start, end }]).title).toBe("2 neue Terminvorschläge");
    expect(availabilityMissingMessage("2027-01-04", false).body).toContain("nächste Woche (ab 4.1.)");
    const e = { id: "e", title: "Preisschnalzen", start: new Date("2027-01-30T23:00:00Z"), end: new Date("2027-01-31T23:00:00Z"), allDay: true, location: null };
    expect(eventUpcomingMessage(e, "2027-01-30")).toMatchObject({ title: "Morgen: Preisschnalzen", body: "Sonntag, 31. Jänner" });
    expect(eventUpcomingMessage(e, "2027-01-31").title).toBe("Heute: Preisschnalzen");
  });
});

describe("täglicher Lauf", () => {
  it("meldet pro Tag nur einmal einen Vorschlag", () => {
    const current = [{ date: "2027-01-05" }, { date: "2027-01-07" }];
    expect(newSuggestionDays(current, ["2027-01-05"])).toEqual([{ date: "2027-01-07" }]);
    expect(newSuggestionDays(current, [])).toHaveLength(2);
  });

  it("erinnert nur Mitglieder ohne Eintrag, einmal pro Woche", () => {
    expect(membersMissingAvailability(["a", "b", "c"], ["a"], ["b"])).toEqual(["c"]);
  });

  it("erinnert nur während der Trainingszeit", () => {
    const season = { starts_on: "2026-12-26", ends_on: "2027-01-31" };
    expect(weekInTrainingTime("2026-12-07", season)).toBe(false);
    expect(weekInTrainingTime("2026-12-21", season)).toBe(true);
    expect(weekInTrainingTime("2027-01-25", season)).toBe(true);
    expect(weekInTrainingTime("2027-02-01", season)).toBe(false);
    expect(weekInTrainingTime("2027-01-04", null)).toBe(false);
  });
});
