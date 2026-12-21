"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import {
  cancelTraining,
  confirmSuggestion,
  reopenTraining,
  saveAttendance,
  updateTraining,
  type ActionState,
} from "./actions";

const selectClass =
  "min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink outline-none focus:border-forest-ink";

/** Vorschlag bestätigen; bei mehreren möglichen Startzeiten kann man wählen */
export function ConfirmForm({ date, startTimes, defaultTime }: { date: string; startTimes: string[]; defaultTime: string }) {
  const [state, action] = useActionState<ActionState, FormData>(confirmSuggestion, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="date" value={date} />
      {startTimes.length > 1 ? (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-muted">Beginn</span>
          <select name="time" defaultValue={defaultTime} className={selectClass}>
            {startTimes.map((t) => (
              <option key={t} value={t}>
                {t} Uhr{t === defaultTime ? " (empfohlen)" : ""}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="time" value={defaultTime} />
      )}
      <FormMessage error={state.error} />
      <SubmitButton pendingText="Bestätige …">Als Training bestätigen</SubmitButton>
    </form>
  );
}

export function EditTrainingForm({
  id,
  date,
  time,
  duration,
  notes,
}: {
  id: string;
  date: string;
  time: string;
  duration: number;
  notes: string;
}) {
  const [state, action] = useActionState<ActionState, FormData>(updateTraining, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Datum" name="date" type="date" defaultValue={date} required />
        <Field label="Beginn" name="time" type="time" step={900} defaultValue={time} required />
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Dauer</span>
        <select name="duration" defaultValue={String(duration)} className={selectClass}>
          {[60, 75, 90, 105, 120, 150, 180].concat([60, 75, 90, 105, 120, 150, 180].includes(duration) ? [] : [duration]).sort((a, b) => a - b).map((m) => (
            <option key={m} value={m}>
              {m} Minuten
            </option>
          ))}
        </select>
      </label>
      <Field label="Notiz (optional)" name="notes" defaultValue={notes} maxLength={500} placeholder="z. B. Treffpunkt hinterm Stadl" />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton>Änderung speichern</SubmitButton>
    </form>
  );
}

export function CancelTrainingForm({ id }: { id: string }) {
  const [state, action] = useActionState<ActionState, FormData>(cancelTraining, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <Field label="Grund" name="reason" required maxLength={300} placeholder="z. B. Coach krank" />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton variant="danger" pendingText="Sage ab …">
        Training absagen
      </SubmitButton>
    </form>
  );
}

export function ReopenTrainingForm({ id }: { id: string }) {
  const [state, action] = useActionState<ActionState, FormData>(reopenTraining, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton variant="secondary" pendingText="Speichern …">
        Absage zurücknehmen
      </SubmitButton>
    </form>
  );
}

export interface AttendanceMember {
  id: string;
  displayName: string;
  isCoach: boolean;
}

/**
 * Anwesenheit abhaken: große Zeilen zum Antippen, vorausgefüllt aus der
 * Verfügbarkeit (oder der schon erfassten Anwesenheit).
 */
export function AttendanceForm({
  id,
  members,
  initial,
  completes,
}: {
  id: string;
  members: AttendanceMember[];
  initial: Record<string, boolean>;
  /** true: Speichern schließt das Training ab */
  completes: boolean;
}) {
  const [state, action] = useActionState<ActionState, FormData>(saveAttendance, {});
  const [present, setPresent] = useState<Record<string, boolean>>(initial);
  const schnalzerCount = members.filter((m) => !m.isCoach && present[m.id]).length;
  const coachThere = members.some((m) => m.isCoach && present[m.id]);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="id" value={id} />
      <ul className="-mx-1 flex flex-col">
        {members.map((m) => (
          <li key={m.id}>
            <input type="hidden" name="member" value={m.id} />
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-1 active:bg-surface-2">
              <input
                type="checkbox"
                name="present"
                value={m.id}
                checked={Boolean(present[m.id])}
                onChange={(e) => setPresent((p) => ({ ...p, [m.id]: e.target.checked }))}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-lg border-2 border-line text-transparent peer-checked:border-forest-ink peer-checked:bg-forest peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-forest-ink"
              >
                <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth={3}>
                  <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={`flex-1 text-[15px] ${present[m.id] ? "" : "text-muted"}`}>
                {m.displayName}
                {m.isCoach ? <span className="text-muted"> · Coach</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted">
        {schnalzerCount} Schnalzer{coachThere ? " und Coach" : ", ohne Coach"} anwesend
      </p>
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingText="Speichern …">{completes ? "Anwesenheit speichern und abschließen" : "Anwesenheit speichern"}</SubmitButton>
    </form>
  );
}
