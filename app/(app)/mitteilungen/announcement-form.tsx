"use client";

import { useActionState } from "react";
import { Field, FormMessage, SubmitButton, Switch } from "@/components/form";
import { postAnnouncement, type ActionState } from "./actions";

export function AnnouncementForm() {
  const [state, action] = useActionState<ActionState, FormData>(postAnnouncement, {});
  return (
    // key: nach dem Senden ein leeres Formular
    <form key={state.sent ?? 0} action={action} className="flex flex-col gap-4">
      <Field label="Titel" name="title" required maxLength={120} placeholder="z. B. Jause nach dem Training" />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-muted">Text (optional)</span>
        <textarea
          name="body"
          rows={4}
          maxLength={2000}
          className="w-full rounded-xl border border-line bg-surface-2 px-4 py-3 text-base text-ink outline-none focus:border-forest-ink"
        />
      </label>
      <Switch name="notify" label="Alle benachrichtigen" description="In der App und per Push" defaultChecked />
      <Switch name="pinned" label="Oben anheften" description="Bleibt ganz oben am Dashboard" />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton pendingText="Veröffentliche …">Veröffentlichen</SubmitButton>
    </form>
  );
}
