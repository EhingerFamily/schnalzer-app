import { describe, expect, it } from "vitest";
import { googleCalendarUrl, outlookAppUrl, trainingIcs } from ".";

const training = {
  id: "11111111-2222-4333-8444-555555555555",
  start: new Date("2027-01-05T17:00:00Z"),
  end: new Date("2027-01-05T18:30:00Z"),
  location: "Schnalzerwiese am Sportplatz, Anthering; Süd",
  url: "https://schnalzer-app.vercel.app/trainings/11111111-2222-4333-8444-555555555555",
  createdAt: new Date("2027-01-01T10:00:00.123Z"),
  updatedAt: new Date("2027-01-02T10:00:00.456Z"),
};

describe("Kalenderdatei", () => {
  const ics = trainingIcs(training);
  const unfolded = ics.replace(/\r\n /g, "");

  it("enthält Beginn und Ende in UTC", () => {
    expect(unfolded).toContain("\r\nDTSTART:20270105T170000Z\r\n");
    expect(unfolded).toContain("\r\nDTEND:20270105T183000Z\r\n");
    expect(unfolded).toContain("\r\nDTSTAMP:20270102T100000Z\r\n");
  });

  it("maskiert Sonderzeichen im Ort", () => {
    expect(unfolded).toContain("LOCATION:Schnalzerwiese am Sportplatz\\, Anthering\\; Süd\r\n");
  });

  it("lässt den Ort weg, wenn keiner eingetragen ist", () => {
    expect(trainingIcs({ ...training, location: null })).not.toContain("LOCATION");
  });

  it("hält die Zeilenlänge von 75 Bytes ein, auch bei Umlauten", () => {
    const long = trainingIcs({ ...training, location: "ü".repeat(200) });
    for (const line of long.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(long.replace(/\r\n /g, "")).toContain(`LOCATION:${"ü".repeat(200)}\r\n`);
  });

  it("behält beim Verschieben die UID und erhöht die Version", () => {
    const moved = trainingIcs({ ...training, start: new Date("2027-01-06T17:00:00Z"), updatedAt: new Date("2027-01-03T10:00:00Z") });
    const field = (s: string, name: string) => s.match(new RegExp(`${name}:(.*)\r\n`))?.[1];
    expect(field(moved, "UID")).toBe(field(ics, "UID"));
    expect(Number(field(moved, "SEQUENCE"))).toBeGreaterThan(Number(field(ics, "SEQUENCE")));
  });
});

describe("Kalender-Links", () => {
  it("Google bekommt UTC-Zeiten und den Ort", () => {
    const p = new URL(googleCalendarUrl(training)).searchParams;
    expect(p.get("dates")).toBe("20270105T170000Z/20270105T183000Z");
    expect(p.get("location")).toBe(training.location);
  });

  it("die Outlook-App bekommt Wiener Ortszeit und %20 statt +", () => {
    const url = outlookAppUrl(training);
    expect(url).toContain("start=2027-01-05T18:00:00&end=2027-01-05T19:30:00");
    expect(url).toContain("title=Schnalzer-Training%20Anthering%20IV");
  });
});
