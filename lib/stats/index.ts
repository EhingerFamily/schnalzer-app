/**
 * Trainingshistorie und Statistik (rein, ohne Datenbank, automatisch getestet).
 *
 * Gezählt wird pro Saison:
 * - abgeschlossene Trainings (Status „completed“) und deren Stunden,
 * - abgesagte Trainings,
 * - geplante, die schon vorbei sind, aber noch nicht abgeschlossen wurden,
 * - mit/ohne Coach: Ist die Anwesenheit erfasst, zählt, ob ein Coach wirklich
 *   da war. Sonst gilt die Planung („mit Coach“ beim Bestätigen).
 * - Teilnahmen pro Mitglied nur aus erfasster Anwesenheit.
 * - Durchschnittliche Beteiligung = anwesende Schnalzer je abgeschlossenem
 *   Training mit erfasster Anwesenheit, geteilt durch die Zahl der Schnalzer,
 *   die damals eingetragen wurden.
 */

export type TrainingStatus = "confirmed" | "cancelled" | "completed";

export interface StatTraining {
  id: string;
  seasonId: string | null;
  start: Date;
  end: Date;
  status: TrainingStatus;
  withCoach: boolean;
}

export interface StatAttendance {
  trainingId: string;
  profileId: string;
  present: boolean;
}

export interface StatMember {
  id: string;
  displayName: string;
  memberType: "schnalzer" | "coach";
  active: boolean;
}

export interface MemberStat {
  id: string;
  displayName: string;
  memberType: "schnalzer" | "coach";
  /** Anwesend bei so vielen abgeschlossenen Trainings */
  present: number;
  /** Bei so vielen abgeschlossenen Trainings wurde Anwesenheit für das Mitglied erfasst */
  recorded: number;
  /** present / recorded, 0–1, null wenn nichts erfasst */
  rate: number | null;
}

export interface SeasonStats {
  completed: number;
  cancelled: number;
  /** Vergangen, aber noch nicht abgeschlossen */
  open: number;
  /** Noch kommend */
  planned: number;
  withCoach: number;
  withoutCoach: number;
  /** Stunden der abgeschlossenen Trainings */
  hours: number;
  /** Abgeschlossene Trainings mit erfasster Anwesenheit */
  withAttendance: number;
  /** Durchschnittlich anwesende Schnalzer je Training (null ohne Daten) */
  avgSchnalzer: number | null;
  /** Durchschnittliche Beteiligung der Schnalzer 0–1 (null ohne Daten) */
  avgRate: number | null;
  members: MemberStat[];
}

/** War bei diesem Training ein Coach dabei? Erfasste Anwesenheit schlägt die Planung. */
export function coachPresent(
  training: Pick<StatTraining, "id" | "withCoach">,
  attendance: StatAttendance[],
  coachIds: Set<string>,
): boolean {
  const rows = attendance.filter((a) => a.trainingId === training.id);
  if (rows.length === 0) return training.withCoach;
  return rows.some((a) => a.present && coachIds.has(a.profileId));
}

export function computeSeasonStats(
  trainings: StatTraining[],
  attendance: StatAttendance[],
  members: StatMember[],
  now: Date,
): SeasonStats {
  const coachIds = new Set(members.filter((m) => m.memberType === "coach").map((m) => m.id));
  const schnalzerIds = new Set(members.filter((m) => m.memberType === "schnalzer").map((m) => m.id));
  const completed = trainings.filter((t) => t.status === "completed");
  const completedIds = new Set(completed.map((t) => t.id));
  const relevant = attendance.filter((a) => completedIds.has(a.trainingId));

  let withCoach = 0;
  let hours = 0;
  for (const t of completed) {
    if (coachPresent(t, relevant, coachIds)) withCoach++;
    hours += (t.end.getTime() - t.start.getTime()) / 3_600_000;
  }

  // Beteiligung je Training mit erfasster Anwesenheit
  const byTraining = new Map<string, StatAttendance[]>();
  for (const a of relevant) {
    const list = byTraining.get(a.trainingId) ?? [];
    list.push(a);
    byTraining.set(a.trainingId, list);
  }
  let presentSum = 0;
  let rateSum = 0;
  let rateCount = 0;
  for (const rows of byTraining.values()) {
    const schnalzerRows = rows.filter((a) => schnalzerIds.has(a.profileId));
    const present = schnalzerRows.filter((a) => a.present).length;
    presentSum += present;
    if (schnalzerRows.length > 0) {
      rateSum += present / schnalzerRows.length;
      rateCount++;
    }
  }
  const withAttendance = byTraining.size;

  const memberStats: MemberStat[] = members
    .map((m): MemberStat & { show: boolean } => {
      const rows = relevant.filter((a) => a.profileId === m.id);
      const present = rows.filter((a) => a.present).length;
      return {
        id: m.id,
        displayName: m.displayName,
        memberType: m.memberType,
        present,
        recorded: rows.length,
        rate: rows.length ? present / rows.length : null,
        // Inaktive nur zeigen, wenn sie in dieser Saison dabei waren
        show: m.active || rows.length > 0,
      };
    })
    .filter((m) => m.show)
    .map((m) => ({ id: m.id, displayName: m.displayName, memberType: m.memberType, present: m.present, recorded: m.recorded, rate: m.rate }))
    .sort((a, b) =>
      a.memberType !== b.memberType
        ? a.memberType === "coach"
          ? -1
          : 1
        : b.present - a.present || a.displayName.localeCompare(b.displayName, "de"),
    );

  const nowMs = now.getTime();
  return {
    completed: completed.length,
    cancelled: trainings.filter((t) => t.status === "cancelled").length,
    open: trainings.filter((t) => t.status === "confirmed" && t.end.getTime() <= nowMs).length,
    planned: trainings.filter((t) => t.status === "confirmed" && t.end.getTime() > nowMs).length,
    withCoach,
    withoutCoach: completed.length - withCoach,
    hours: Math.round(hours * 10) / 10,
    withAttendance,
    avgSchnalzer: withAttendance ? Math.round((presentSum / withAttendance) * 10) / 10 : null,
    avgRate: rateCount ? rateSum / rateCount : null,
    members: memberStats,
  };
}

/** Prozent ohne Nachkommastellen, z. B. „92 %“ */
export function percent(rate: number | null): string {
  return rate === null ? "–" : `${Math.round(rate * 100)} %`;
}

/** Zahl mit Komma, z. B. 9,5 */
export function decimal(value: number | null, digits = 1): string {
  if (value === null) return "–";
  return value.toLocaleString("de-AT", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** Vorschlag für die Anwesenheitsliste: schon erfasst, sonst laut Verfügbarkeit (ohne Angaben: alle) */
export function defaultAttendance(
  memberIds: string[],
  recorded: StatAttendance[],
  availableIds: string[],
): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  // Hat niemand Zeiten eingetragen (z. B. spontan angesetzt), sind erst einmal alle angehakt
  const available = new Set(availableIds.length ? availableIds : memberIds);
  const byMember = new Map(recorded.map((a) => [a.profileId, a.present]));
  for (const id of memberIds) result[id] = byMember.get(id) ?? available.has(id);
  return result;
}

export interface SeasonInfo {
  id: string;
  label: string;
  startYear: number;
  startsOn: string;
  endsOn: string;
}

/**
 * Ordnet ein Training einer Saison zu. Hat es keine (z. B. ein Training
 * kurz vor dem 26.12. oder vor dem Anlegen der Saison), zählt das Datum:
 * die Saison, in die es fällt, sonst die, die innerhalb von 6 Wochen beginnt.
 */
export function seasonOf(t: { seasonId: string | null; start: Date }, seasons: SeasonInfo[], dayOf: (d: Date) => string): string | null {
  if (t.seasonId) return t.seasonId;
  const day = dayOf(t.start);
  const inside = seasons.find((s) => s.startsOn <= day && day <= s.endsOn);
  if (inside) return inside.id;
  const soon = seasons
    .filter((s) => s.startsOn > day && new Date(`${s.startsOn}T12:00:00Z`).getTime() - new Date(`${day}T12:00:00Z`).getTime() <= 42 * 86_400_000)
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))[0];
  return soon?.id ?? null;
}

/** Saison, die heute läuft oder in den nächsten Wochen beginnt, sonst die letzte begonnene */
export function currentSeasonId(seasons: SeasonInfo[], today: string): string | null {
  const now = seasonOf({ seasonId: null, start: new Date(`${today}T12:00:00Z`) }, seasons, (d) => d.toISOString().slice(0, 10));
  if (now) return now;
  const started = seasons.filter((s) => s.startsOn <= today).sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];
  return started?.id ?? seasons[0]?.id ?? null;
}
