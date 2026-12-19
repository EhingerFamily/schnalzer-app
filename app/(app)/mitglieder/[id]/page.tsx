import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Avatar, Badge, Card, Notice, PageHeader } from "@/components/ui";
import { getAppUrl } from "@/lib/app-url";
import { requireAdmin } from "@/lib/auth";
import { getMember } from "@/lib/members";
import { generatePassword } from "@/lib/password";
import { secretKeyProblem } from "@/lib/supabase/admin";
import { formatVienna } from "@/lib/time";
import { EditMemberForm, ResetPasswordForm } from "./member-forms";

export const metadata: Metadata = { title: "Mitglied bearbeiten" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function MitgliedPage({ params }: PageProps<"/mitglieder/[id]">) {
  const me = await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const member = await getMember(id);
  if (!member) notFound();
  const keyProblem = secretKeyProblem();
  const isSelf = member.id === me.id;

  return (
    <>
      <PageHeader title={member.displayName} back={{ href: "/mitglieder", label: "Mitglieder" }} />
      <div className="flex flex-col gap-4">
        <Card>
          <div className="flex items-center gap-3">
            <Avatar
              name={member.displayName}
              tone={!member.active ? "muted" : member.memberType === "coach" ? "coach" : "default"}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-muted">Benutzername</p>
              <p className="truncate font-mono text-[15px] font-medium">{member.login ?? "kein Login"}</p>
            </div>
            {!member.active ? <Badge tone="danger">Inaktiv</Badge> : null}
          </div>
          {member.lastSignInAt !== undefined ? (
            <p className="mt-3 text-sm text-muted">
              {member.lastSignInAt
                ? `Zuletzt angemeldet am ${formatVienna(member.lastSignInAt, "d. MMMM yyyy 'um' HH:mm").replace("Januar", "Jänner")} Uhr`
                : "Hat sich noch nie angemeldet."}
            </p>
          ) : null}
        </Card>

        <Card title="Daten und Rechte">
          <EditMemberForm member={member} isSelf={isSelf} />
        </Card>

        <Card title="Passwort">
          {keyProblem ? (
            <Notice>{keyProblem}.</Notice>
          ) : (
            <ResetPasswordForm member={member} suggestedPassword={generatePassword()} appUrl={await getAppUrl()} />
          )}
        </Card>
      </div>
    </>
  );
}
