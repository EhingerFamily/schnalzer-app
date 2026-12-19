"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { updateSettings, type SettingsState } from "./actions";

export interface SettingsValues {
  group_name: string;
  training_location: string | null;
  training_duration_min: number;
  min_schnalzer: number;
  trainings_per_week_min: number;
  trainings_per_week_max: number;
  earliest_start: string;
  latest_end: string;
}

export function SettingsForm({ settings }: { settings: SettingsValues }) {
  const [state, formAction] = useActionState<SettingsState, FormData>(updateSettings, {});
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field label="Name der Gruppe" name="group_name" required maxLength={80} defaultValue={settings.group_name} />
      <Field
        label="Trainingsort"
        name="training_location"
        maxLength={200}
        defaultValue={settings.training_location ?? ""}
        placeholder="z. B. Wiese beim Feuerwehrhaus"
      />
      <div className="grid grid-cols-2 items-end gap-3">
        <Field
          label="Dauer (Minuten)"
          name="training_duration_min"
          type="number"
          inputMode="numeric"
          min={30}
          max={240}
          step={5}
          required
          defaultValue={settings.training_duration_min}
        />
        <Field
          label="Mind. Schnalzer"
          name="min_schnalzer"
          type="number"
          inputMode="numeric"
          min={1}
          max={20}
          required
          defaultValue={settings.min_schnalzer}
        />
        <Field
          label="Pro Woche mind."
          name="trainings_per_week_min"
          type="number"
          inputMode="numeric"
          min={0}
          max={7}
          required
          defaultValue={settings.trainings_per_week_min}
        />
        <Field
          label="Pro Woche max."
          name="trainings_per_week_max"
          type="number"
          inputMode="numeric"
          min={1}
          max={7}
          required
          defaultValue={settings.trainings_per_week_max}
        />
        <Field
          label="Frühester Beginn"
          name="earliest_start"
          type="time"
          step={900}
          required
          defaultValue={settings.earliest_start.slice(0, 5)}
        />
        <Field
          label="Spätestes Ende"
          name="latest_end"
          type="time"
          step={900}
          required
          defaultValue={settings.latest_end.slice(0, 5)}
        />
      </div>
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton>Einstellungen speichern</SubmitButton>
    </form>
  );
}
