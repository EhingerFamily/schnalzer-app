"use client";

import { useActionState, useRef, useEffect } from "react";
import { Field, FormMessage, SubmitButton } from "@/components/form";
import { changeOwnPassword, updateOwnName, type AccountState } from "./actions";

export function NameForm({ displayName }: { displayName: string }) {
  const [state, formAction] = useActionState<AccountState, FormData>(updateOwnName, {});
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label="Name" name="display_name" required maxLength={80} defaultValue={displayName} autoComplete="name" />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton variant="secondary">Name speichern</SubmitButton>
    </form>
  );
}

export function PasswordForm({ username }: { username: string }) {
  const [state, formAction] = useActionState<AccountState, FormData>(changeOwnPassword, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.success) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      {/* Hilft dem Passwort-Manager am Handy, das neue Passwort richtig zu speichern */}
      <input type="text" name="username" autoComplete="username" defaultValue={username} hidden readOnly />
      <Field
        label="Neues Passwort"
        name="password"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
        hint="Mindestens 8 Zeichen"
      />
      <Field
        label="Neues Passwort wiederholen"
        name="password_repeat"
        type="password"
        required
        minLength={8}
        autoComplete="new-password"
      />
      <FormMessage error={state.error} success={state.success} />
      <SubmitButton variant="secondary">Passwort ändern</SubmitButton>
    </form>
  );
}
