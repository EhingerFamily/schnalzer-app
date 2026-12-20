"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { createGaudi, createSeason, deleteEvent, updateEvent, type EventState } from "./actions";

export interface EventFormValues {
  id?: string;
  type: "silvester" | "gemeinde" | "preis" | "gaudi";
  title: string;
  date: string;
  allDay: boolean;
  start: string;
  end: string;
  location: string;
  notes: string;
}

/** Anlegen (Gaudischnalzen) oder Bearbeiten einer Veranstaltung */
export function EventForm({ values, calculatedHint }: { values: EventFormValues; calculatedHint?: string }) {
  const isNew = !values.id;
  const [state, action] = useActionState<EventState, FormData>(isNew ? createGaudi : updateEvent, {});
  const [allDay, setAllDay] = useState(values.allDay);

  return (
    <form action={action} className="flex flex-col gap-4">
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      {values.type === "gaudi" ? (
        <Field label="Bezeichnung" name="title" defaultValue={values.title} maxLength={80} placeholder="Gaudischnalzen" />
      ) : null}
      <Field label="Datum" name="date" type="date" defaultValue={values.date} required hint={calculatedHint} />

      <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-[15px] font-medium">Ganztägig</span>
          <span className="block text-sm text-muted">Wenn die Uhrzeit noch nicht feststeht</span>
        </span>
        <input
          type="checkbox"
          name="all_day"
          checked={allDay}
          onChange={(e) => setAllDay(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className="relative h-7 w-12 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-6 after:rounded-full after:bg-ink after:transition-transform peer-checked:bg-forest-ink peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-forest-ink"
        />
      </label>

      {allDay ? null : (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Beginn" name="start" type="time" step={900} defaultValue={values.start} required />
          <Field label="Ende" name="end" type="time" step={900} defaultValue={values.end} required />
        </div>
      )}

      <Field label="Ort (optional)" name="location" defaultValue={values.location} maxLength={200} placeholder="z. B. Festplatz Anthering" />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Notiz (optional)</span>
        <textarea
          name="notes"
          defaultValue={values.notes}
          maxLength={1000}
          rows={3}
          placeholder="z. B. Treffpunkt, Startnummer, Tracht"
          className="w-full rounded-xl border border-line bg-surface-2 px-4 py-3 text-base text-ink outline-none focus:border-forest-ink"
        />
      </label>

      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingText={isNew ? "Lege an …" : "Speichern …"}>{isNew ? "Gaudischnalzen anlegen" : "Speichern"}</SubmitButton>
    </form>
  );
}

export function DeleteEventForm({ id }: { id: string }) {
  const [state, action] = useActionState<EventState, FormData>(deleteEvent, {});
  const [armed, setArmed] = useState(false);
  if (!armed)
    return (
      <button
        type="button"
        onClick={() => setArmed(true)}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-danger/50 px-5 text-[15px] font-semibold text-danger hover:bg-danger/10"
      >
        Gaudischnalzen löschen
      </button>
    );
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <p className="text-[15px]">Wirklich löschen? Das lässt sich nicht rückgängig machen.</p>
      <FormMessage error={state.error} />
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setArmed(false)}
          className="min-h-12 rounded-xl bg-surface-2 text-[15px] font-semibold text-ink hover:bg-line"
        >
          Abbrechen
        </button>
        <SubmitButton variant="danger" pendingText="Lösche …">
          Löschen
        </SubmitButton>
      </div>
    </form>
  );
}

export function CreateSeasonForm({ startYear, label }: { startYear: number; label: string }) {
  const [state, action] = useActionState<EventState, FormData>(createSeason, {});
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="start_year" value={startYear} />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingText="Lege an …">Saison {label} anlegen</SubmitButton>
    </form>
  );
}
