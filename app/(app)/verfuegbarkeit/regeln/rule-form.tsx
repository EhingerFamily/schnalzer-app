"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { addRule, type ActionState } from "../actions";

const DAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

const selectClass =
  "min-h-12 w-full rounded-xl border border-line bg-surface-2 px-3 text-base text-ink outline-none focus:border-forest-ink";

export function RuleForm({
  profileId,
  starts,
  ends,
  today,
  seasonEnd,
}: {
  profileId: string;
  starts: string[];
  ends: string[];
  today: string;
  seasonEnd: string;
}) {
  const [state, formAction] = useActionState<ActionState, FormData>(addRule, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="profile_id" value={profileId} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-muted">Wochentage</legend>
        <div className="grid grid-cols-7 gap-1">
          {DAYS.map((d, i) => (
            <label key={d} className="relative">
              <input type="checkbox" name="weekday" value={i + 1} className="peer sr-only" />
              <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg bg-surface-2 text-[15px] font-medium text-muted peer-checked:bg-forest peer-checked:text-ink peer-focus-visible:outline-2 peer-focus-visible:outline-forest-ink">
                {d}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-muted">Von</span>
          <select name="start" defaultValue={starts.includes("18:00") ? "18:00" : starts[0]} className={selectClass}>
            {starts.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-muted">Bis</span>
          <select name="end" defaultValue={ends.includes("21:30") ? "21:30" : ends[ends.length - 1]} className={selectClass}>
            {ends.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gilt ab" name="valid_from" type="date" defaultValue={today} required />
        <Field label="Gilt bis" name="valid_until" type="date" defaultValue={seasonEnd} required hint="Standard: Saisonende" />
      </div>
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingText="Trage ein …">Speichern und eintragen</SubmitButton>
    </form>
  );
}
