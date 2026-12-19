"use client";

import { useActionState } from "react";
import { FormMessage, SubmitButton } from "@/components/form";
import { copyWeek, type ActionState } from "./actions";

export function CopyWeekForm({ monday, profileId }: { monday: string; profileId: string }) {
  const [state, formAction] = useActionState<ActionState, FormData>(copyWeek, {});
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Übernimmt alle Einträge dieser Woche. Was in den Zielwochen schon steht, wird ersetzt.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <form action={formAction}>
          <input type="hidden" name="monday" value={monday} />
          <input type="hidden" name="profile_id" value={profileId} />
          <input type="hidden" name="target" value="next" />
          <SubmitButton variant="secondary" pendingText="Kopiere …" className="w-full">
            Nächste Woche
          </SubmitButton>
        </form>
        <form action={formAction}>
          <input type="hidden" name="monday" value={monday} />
          <input type="hidden" name="profile_id" value={profileId} />
          <input type="hidden" name="target" value="season" />
          <SubmitButton variant="secondary" pendingText="Kopiere …" className="w-full">
            Bis Saisonende
          </SubmitButton>
        </form>
      </div>
      <FormMessage error={state.error} success={state.success} />
    </div>
  );
}
