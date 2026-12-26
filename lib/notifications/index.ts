import { formatVienna } from "@/lib/time";

/**
 * Benachrichtigungen: Texte und die Entscheidungen des täglichen Laufs
 * (rein, ohne Datenbank, automatisch getestet).
 */

export type NotificationType =
  | "suggestion_new"
  | "training_confirmed"
  | "training_changed"
  | "training_cancelled"
  | "training_reminder"
  | "availability_missing"
  | "event_upcoming"
  | "announcement";

export interface NotificationMessage {
  type: NotificationType;
  title: string;
  body: string;
  /** Seite, die beim Antippen aufgeht */
  url: string;
  /** Zusatzdaten, z. B. um Erinnerungen nicht doppelt zu schicken */
  payload?: Record<string, string>;
}

export const TYPE_LABEL: Record<NotificationType, string> = {
  suggestion_new: "Neue Vorschläge",
  training_confirmed: "Training bestätigt",
  training_changed: "Training geändert",
  training_cancelled: "Training abgesagt",
  training_reminder: "Erinnerung",
  availability_missing: "Verfügbarkeit fehlt",
  event_upcoming: "Veranstaltung",
  announcement: "Mitteilung",
};

/** „Di, 5.1., 18:00–19:30 Uhr“ */
export function shortSlot(start: Date, end: Date): string {
  return `${formatVienna(start, "EEEEEE, d.M.")}, ${formatVienna(start, "HH:mm")}–${formatVienna(end, "HH:mm")} Uhr`;
}

interface TrainingInfo {
  id: string;
  start: Date;
  end: Date;
  withCoach: boolean;
  location?: string | null;
}

export function trainingConfirmedMessage(t: TrainingInfo): NotificationMessage {
  return {
    type: "training_confirmed",
    title: "Neues Training",
    body: `${shortSlot(t.start, t.end)}${t.withCoach ? "" : " (ohne Coach)"}${t.location ? ` · ${t.location}` : ""}`,
    url: `/trainings/${t.id}`,
    payload: { training_id: t.id },
  };
}

export function trainingChangedMessage(before: { start: Date; end: Date }, after: TrainingInfo): NotificationMessage {
  const sameTime = before.start.getTime() === after.start.getTime() && before.end.getTime() === after.end.getTime();
  return {
    type: "training_changed",
    title: sameTime ? "Training: Hinweis geändert" : "Training verschoben",
    body: sameTime ? shortSlot(after.start, after.end) : `Neu: ${shortSlot(after.start, after.end)} (statt ${shortSlot(before.start, before.end)})`,
    url: `/trainings/${after.id}`,
    payload: { training_id: after.id },
  };
}

export function trainingReopenedMessage(t: TrainingInfo): NotificationMessage {
  return {
    type: "training_changed",
    title: "Training findet doch statt",
    body: shortSlot(t.start, t.end),
    url: `/trainings/${t.id}`,
    payload: { training_id: t.id },
  };
}

export function trainingCancelledMessage(t: TrainingInfo, reason: string): NotificationMessage {
  return {
    type: "training_cancelled",
    title: "Training abgesagt",
    body: `${shortSlot(t.start, t.end)} – ${reason}`,
    url: `/trainings/${t.id}`,
    payload: { training_id: t.id },
  };
}

/** „Training in 30 Minuten“; bei kurzfristig angesetzten Trainings mit der wirklichen Restzeit */
export function trainingReminderMessage(t: TrainingInfo, now: Date): NotificationMessage {
  const minutes = Math.max(1, Math.ceil((t.start.getTime() - now.getTime()) / 60_000));
  return {
    type: "training_reminder",
    title: `Training in ${minutes} ${minutes === 1 ? "Minute" : "Minuten"}`,
    body: `${formatVienna(t.start, "HH:mm")}–${formatVienna(t.end, "HH:mm")} Uhr${t.withCoach ? "" : " (ohne Coach)"}${t.location ? ` · ${t.location}` : ""}`,
    url: `/trainings/${t.id}`,
    payload: { training_id: t.id },
  };
}

export function announcementMessage(a: { id: string; title: string; body: string; author: string }): NotificationMessage {
  const text = a.body.trim().replace(/\s+/g, " ");
  return {
    type: "announcement",
    title: a.title,
    body: `${a.author}${text ? `: ${text.length > 140 ? `${text.slice(0, 139)}…` : text}` : ""}`,
    url: "/mitteilungen",
    payload: { announcement_id: a.id },
  };
}

export function suggestionsMessage(monday: string, slots: { start: Date; end: Date }[]): NotificationMessage {
  const list = slots
    .slice(0, 3)
    .map((s) => shortSlot(s.start, s.end))
    .join(" · ");
  return {
    type: "suggestion_new",
    title: slots.length === 1 ? "Neuer Terminvorschlag" : `${slots.length} neue Terminvorschläge`,
    body: `${list}${slots.length > 3 ? " …" : ""}. Bitte bestätigen.`,
    url: `/trainings?woche=${monday}`,
    payload: { week: monday },
  };
}

export function availabilityMissingMessage(monday: string, thisWeek: boolean): NotificationMessage {
  return {
    type: "availability_missing",
    title: "Wann kannst du?",
    body: `Für ${thisWeek ? "diese" : "nächste"} Woche (ab ${formatVienna(new Date(`${monday}T12:00:00Z`), "d.M.")}) hast du noch keine Zeiten eingetragen.`,
    url: `/verfuegbarkeit?woche=${monday}`,
    payload: { week: monday },
  };
}

export function eventUpcomingMessage(e: { id: string; title: string; start: Date; end: Date; allDay: boolean; location: string | null }, today: string): NotificationMessage {
  const day = formatVienna(e.start, "yyyy-MM-dd");
  const when = day === today ? "Heute" : "Morgen";
  return {
    type: "event_upcoming",
    title: `${when}: ${e.title}`,
    body: `${formatVienna(e.start, "EEEE, d. MMMM").replace("Januar", "Jänner")}${e.allDay ? "" : `, ${formatVienna(e.start, "HH:mm")} Uhr`}${e.location ? ` · ${e.location}` : ""}`,
    url: `/saison/${e.id}`,
    payload: { event_id: e.id },
  };
}

/**
 * Welche Vorschläge sind neu? Neu ist ein Tag, für den in dieser Woche noch
 * kein Vorschlag gemeldet wurde. So gibt es keine zweite Meldung, nur weil
 * sich die empfohlene Startzeit um eine Viertelstunde verschiebt.
 */
export function newSuggestionDays<T extends { date: string }>(current: T[], alreadyNotifiedDates: Iterable<string>): T[] {
  const known = new Set(alreadyNotifiedDates);
  return current.filter((s) => !known.has(s.date));
}

/**
 * Wer bekommt eine Erinnerung, weil für die Woche nichts eingetragen ist?
 * Nur aktive Mitglieder, nur einmal pro Woche.
 */
export function membersMissingAvailability(
  memberIds: string[],
  profilesWithEntries: Iterable<string>,
  alreadyReminded: Iterable<string>,
): string[] {
  const has = new Set(profilesWithEntries);
  const reminded = new Set(alreadyReminded);
  return memberIds.filter((id) => !has.has(id) && !reminded.has(id));
}

/**
 * Erinnert wird nur während der Trainingszeit: ab einer Woche vor
 * Saisonbeginn bis zum Preisschnalzen.
 */
export function weekInTrainingTime(monday: string, season: { starts_on: string; ends_on: string } | null): boolean {
  if (!season) return false;
  const sunday = new Date(`${monday}T12:00:00Z`);
  sunday.setUTCDate(sunday.getUTCDate() + 6);
  const sundayIso = sunday.toISOString().slice(0, 10);
  const from = new Date(`${season.starts_on}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 7);
  return sundayIso >= from.toISOString().slice(0, 10) && monday <= season.ends_on;
}
