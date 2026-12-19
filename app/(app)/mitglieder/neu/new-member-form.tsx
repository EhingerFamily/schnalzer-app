"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CredentialsBox, Field, FormMessage, Segmented, SubmitButton, Switch } from "@/components/form";
import { normalizeUsername } from "@/lib/username";
import { createMember, type CredentialsState } from "../actions";

export function NewMemberForm({ suggestedPassword, appUrl }: { suggestedPassword: string; appUrl: string }) {
  const [state, formAction] = useActionState<CredentialsState, FormData>(createMember, {});
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);

  if (state.credentials) {
    return (
      <div className="flex flex-col gap-4">
        <CredentialsBox {...state.credentials} appUrl={appUrl} />
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/mitglieder"
            className="flex min-h-12 items-center justify-center rounded-xl bg-surface-2 text-[15px] font-semibold"
          >
            Zur Liste
          </Link>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-12 rounded-xl bg-surface-2 text-[15px] font-semibold"
          >
            Noch eines
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <Field
        label="Name"
        name="display_name"
        required
        maxLength={80}
        autoComplete="off"
        placeholder="z. B. Sepp Huber"
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          if (!usernameTouched) setUsername(normalizeUsername(e.target.value));
        }}
      />
      <Field
        label="Benutzername zum Anmelden"
        name="username"
        required
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        value={username}
        onChange={(e) => {
          setUsernameTouched(true);
          setUsername(e.target.value);
        }}
        hint="Kleinbuchstaben, Ziffern und Punkt. Wird aus dem Namen vorgeschlagen."
      />
      <Segmented
        name="member_type"
        label="Rolle"
        defaultValue="schnalzer"
        options={[
          { value: "schnalzer", label: "Schnalzer" },
          { value: "coach", label: "Coach" },
        ]}
      />
      <Switch name="is_admin" label="Administrator" description="Darf Mitglieder und Einstellungen verwalten" />
      <Field
        label="Erstes Passwort"
        name="password"
        required
        minLength={8}
        defaultValue={suggestedPassword}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        hint="Vorschlag, kann geändert werden. Das Mitglied ändert es später selbst."
      />
      <FormMessage error={state.error} />
      <SubmitButton pendingText="Anlegen …">Mitglied anlegen</SubmitButton>
    </form>
  );
}
