import type { Metadata } from "next";
import { Card, Notice, PageHeader } from "@/components/ui";
import { getAppUrl } from "@/lib/app-url";
import { requireAdmin } from "@/lib/auth";
import { generatePassword } from "@/lib/password";
import { secretKeyProblem } from "@/lib/supabase/admin";
import { NewMemberForm } from "./new-member-form";

export const metadata: Metadata = { title: "Mitglied anlegen" };

export default async function NeuesMitgliedPage() {
  await requireAdmin();
  const keyProblem = secretKeyProblem();

  return (
    <>
      <PageHeader title="Mitglied anlegen" back={{ href: "/mitglieder", label: "Mitglieder" }} />
      <div className="flex flex-col gap-4">
        {keyProblem ? (
          <Notice>
            <strong>Anlegen geht noch nicht:</strong> {keyProblem}.
          </Notice>
        ) : null}
        <Card>
          <NewMemberForm suggestedPassword={generatePassword()} appUrl={await getAppUrl()} />
        </Card>
      </div>
    </>
  );
}
