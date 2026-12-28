import { formatVienna } from "@/lib/time";

/**
 * Ein Training in den eigenen Kalender übernehmen: Kalenderdatei (.ics) für
 * Apple und Outlook am Computer, vorausgefüllte Links für Google und die Outlook-App.
 */

export interface CalendarEntry {
  id: string;
  start: Date;
  end: Date;
  location: string | null;
  /** Adresse der Trainingsseite in der App */
  url: string;
}

export const CALENDAR_TITLE = "Schnalzer-Training Anthering IV";

/** Zeitpunkt in UTC, wie ihn iCalendar und Google erwarten: 20270105T170000Z */
function utcStamp(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z").replace(/[-:]/g, "");
}

function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");
}

/** Zeilen dürfen laut RFC 5545 höchstens 75 Bytes lang sein, Fortsetzungen beginnen mit einem Leerzeichen */
function foldLine(line: string): string {
  const encoder = new TextEncoder();
  let out = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) {
      out += "\r\n ";
      bytes = 1;
    }
    out += char;
    bytes += size;
  }
  return out;
}

/**
 * Kalenderdatei mit genau einem Termin. Die UID bleibt pro Training gleich, damit
 * Kalender ein verschobenes Training beim erneuten Hinzufügen als denselben Termin erkennen.
 */
export function trainingIcs(t: CalendarEntry & { createdAt: Date; updatedAt: Date }): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Anthering IV//Schnalzer-App//DE",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:training-${t.id}@schnalzer-app`,
    `DTSTAMP:${utcStamp(t.updatedAt)}`,
    `SEQUENCE:${Math.max(0, Math.floor((t.updatedAt.getTime() - t.createdAt.getTime()) / 1000))}`,
    `DTSTART:${utcStamp(t.start)}`,
    `DTEND:${utcStamp(t.end)}`,
    `SUMMARY:${escapeText(CALENDAR_TITLE)}`,
    ...(t.location ? [`LOCATION:${escapeText(t.location)}`] : []),
    `DESCRIPTION:${escapeText(`Details: ${t.url}`)}`,
    `URL:${t.url}`,
    "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

/** Öffnet am Android-Handy die Google-Kalender-App, sonst die Webseite, mit ausgefülltem Termin */
export function googleCalendarUrl(t: CalendarEntry): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: CALENDAR_TITLE,
    dates: `${utcStamp(t.start)}/${utcStamp(t.end)}`,
    ctz: "Europe/Vienna",
    details: `Details: ${t.url}`,
  });
  if (t.location) params.set("location", t.location);
  return `https://calendar.google.com/calendar/render?${params}`;
}

/**
 * Öffnet die Outlook-App am Handy mit ausgefülltem Termin. Die App kennt nur
 * Ortszeit ohne Zeitzone und versteht "+" nicht als Leerzeichen.
 */
export function outlookAppUrl(t: CalendarEntry): string {
  const local = (d: Date) => formatVienna(d, "yyyy-MM-dd'T'HH:mm:ss");
  const params = [`title=${encodeURIComponent(CALENDAR_TITLE)}`, `start=${local(t.start)}`, `end=${local(t.end)}`];
  if (t.location) params.push(`location=${encodeURIComponent(t.location)}`);
  return `ms-outlook://events/new?${params.join("&")}`;
}

/** Pfad der Kalenderdatei (ohne Login abrufbar, siehe Route) */
export function icsPath(id: string): string {
  return `/api/kalender/${id}/training.ics`;
}
