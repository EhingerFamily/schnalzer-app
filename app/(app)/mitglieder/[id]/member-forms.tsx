"use client";

import { useActionState } from "react";
import { CredentialsBox, Field, FormMessage, Segmented, SubmitButton, Switch } from "@/components/form";
import type { MemberRow } from "@/lib/members";
import { resetPassword, updateMember, type CredentialsState, type UpdateState } from "../actions";

export function EditMemberForm({ member, isSelf }: { member: MemberRow; isSelf: boolean }) {
  const [state, formAction] = useActionState<UpdateState, FormData>(updateMember, {});
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={member.id} />
      <Field label="Name" name="display_name" required maxLength={80} defaultValue={member.displayName} />
      <Segmented
        name="member_type"
        label="Rolle"
        defaultValue={member.memberType}
        options={[
          { value: "schnalzer", label: "Schnalzer" },
          { value: "coach", label: "Coach" },
        ]}
      />
      <div className="flex flex-col divide-y divide-line">
        <div className="pb-2">
          <Switch
            name="is_admin"
            label="Administrator"
            description={isSelf ? "Dein eigenes Admin-Recht kannst du nicht abgeben" : "Darf Mitglieder und Einstellungen verwalten"}
            defaultChecked={member.isAdmin}
            disabled={isSelf}
          />
          {isSelf ? <input type="hidden" name="is_admin" value="on" /> : null}
        </div>
        <div className="pt-2">
          <Switch
            name="active"
            label="Aktiv"
            description={isSelf ? "Du kannst dich nicht selbst deaktivieren" : "Deaktivierte Mitglieder können sich nicht anmelden"}
            defaultChecked={member.active}
            disabled={isSelf}
          />
          {isSelf ? <input type="hidden" name="active" value="on" /> : null}
        </div>
      </div>
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton>Speichern</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm({
  member,
  suggestedPassword,
  appUrl,
}: {
  member: MemberRow;
  suggestedPassword: string;
  appUrl: string;
}) {
  const [state, formAction] = useActionState<CredentialsState, FormData>(resetPassword, {});

  if (state.credentials) return <CredentialsBox {...state.credentials} appUrl={appUrl} />;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={member.id} />
      <input type="hidden" name="display_name" value={member.displayName} />
      <p className="text-[15px] text-muted">
        Passwort vergessen? Hier bekommt {member.displayName.split(" ")[0]} ein neues. Das alte gilt dann nicht mehr.
      </p>
      <Field
        label="Neues Passwort"
        name="password"
        required
        minLength={8}
        defaultValue={suggestedPassword}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
      />
      <FormMessage error={state.error} />
      <SubmitButton variant="secondary" pendingText="Setze zurück …">
        Passwort zurücksetzen
      </SubmitButton>
    </form>
  );
}
