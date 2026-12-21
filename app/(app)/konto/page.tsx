import type { Metadata } from "next";
import { Avatar, Badge, Card, PageHeader } from "@/components/ui";
import { PushSettings } from "@/components/pwa/push-settings";
import { requireMember } from "@/lib/auth";
import { getPushPublicKey } from "@/lib/notifications/send";
import { usernameFromEmail } from "@/lib/username";
import { logout } from "../../(auth)/login/actions";
import { NameForm, PasswordForm } from "./account-forms";

export const metadata: Metadata = { title: "Mein Konto" };

export default async function KontoPage() {
  const me = await requireMember();
  const login = usernameFromEmail(me.email) ?? me.email ?? "";

  return (
    <>
      <PageHeader title="Mein Konto" />
      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar name={me.displayName} tone={me.memberType === "coach" ? "coach" : "default"} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-semibold">{me.displayName}</p>
              <p className="truncate text-sm text-muted">
                Anmelden mit: <span className="font-mono text-ink">{login}</span>
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Badge tone={me.memberType === "coach" ? "green" : "default"}>
              {me.memberType === "coach" ? "Coach" : "Schnalzer"}
            </Badge>
            {me.isAdmin ? <Badge tone="gold">Administrator</Badge> : null}
          </div>
        </Card>

        <section id="push" className="scroll-mt-20">
          <Card title="Push-Benachrichtigungen">
            <PushSettings publicKey={getPushPublicKey()} />
            <p className="mt-3 text-sm text-muted">
              Gilt nur für dieses Gerät. Benachrichtigt wird bei neuen, geänderten und abgesagten Trainings, Mitteilungen, anstehenden
              Veranstaltungen und wenn deine Zeiten für die Woche fehlen.
            </p>
          </Card>
        </section>

        <Card title="Name">
          <NameForm displayName={me.displayName} />
        </Card>

        <Card title="Passwort ändern">
          <PasswordForm username={login} />
        </Card>

        <form action={logout}>
          <button
            type="submit"
            className="min-h-12 w-full rounded-xl border border-line text-[15px] font-medium text-muted hover:text-ink"
          >
            Abmelden
          </button>
        </form>
      </div>
    </>
  );
}
