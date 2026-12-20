"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import {
  cancelTraining,
  completeTraining,
  confirmSuggestion,
  reopenTraining,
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

export function SimpleTrainingAction({
  id,
  kind,
}: {
  id: string;
  kind: "complete" | "reopen";
}) {
  const [state, action] = useActionState<ActionState, FormData>(kind === "complete" ? completeTraining : reopenTraining, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton variant="secondary" pendingText="Speichern …">
        {kind === "complete" ? "Als abgeschlossen markieren" : "Absage zurücknehmen"}
      </SubmitButton>
    </form>
  );
}
