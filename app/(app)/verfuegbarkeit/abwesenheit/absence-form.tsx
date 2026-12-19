"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { saveAbsence, type ActionState } from "../actions";

export function AbsenceForm({ profileId, today }: { profileId: string; today: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(saveAbsence, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="profile_id" value={profileId} />
      <p className="text-[15px] text-muted">
        Alle Tage in diesem Zeitraum werden auf „nicht verfügbar“ gesetzt. Was dort schon eingetragen war, wird ersetzt.
      </p>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Von" name="from" type="date" defaultValue={today} required />
        <Field label="Bis (einschließlich)" name="to" type="date" defaultValue={today} required />
      </div>
      <FormMessage error={state.error} />
      <SubmitButton>Abwesenheit speichern</SubmitButton>
    </form>
  );
}
