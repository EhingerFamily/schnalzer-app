import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon, PlusIcon } from "@/components/icons";
import { Avatar, Badge, Card, Notice, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { listMembers, type MemberRow } from "@/lib/members";
import { secretKeyProblem } from "@/lib/supabase/admin";
import { formatVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Mitglieder" };

function lastSeen(m: MemberRow) {
  if (m.lastSignInAt === undefined) return null;
  if (!m.lastSignInAt) return "nie angemeldet";
  return `zuletzt ${formatVienna(m.lastSignInAt, "d.M.")}`;
}

function MemberList({ members, editable }: { members: MemberRow[]; editable: boolean }) {
  return (
    <ul className="-mx-4 divide-y divide-line sm:-mx-5">
      {members.map((m) => {
        const content = (
          <>
            <Avatar
              name={m.displayName}
              tone={!m.active ? "muted" : m.memberType === "coach" ? "coach" : "default"}
            />
            <div className="min-w-0 flex-1">
              <p className={`truncate text-[15px] font-medium ${m.active ? "" : "text-muted line-through"}`}>
                {m.displayName}
              </p>
              {editable ? (
                <p className="truncate text-sm text-muted">
                  {m.login ?? "kein Login"}
                  {lastSeen(m) ? ` · ${lastSeen(m)}` : ""}
                </p>
              ) : null}
            </div>
            <span className="flex shrink-0 gap-1.5">
              {m.memberType === "coach" ? <Badge tone="green">Coach</Badge> : null}
              {m.isAdmin ? <Badge tone="gold">Admin</Badge> : null}
              {!m.active ? <Badge tone="danger">Inaktiv</Badge> : null}
            </span>
            {editable ? <ChevronRightIcon className="size-5 shrink-0 text-muted" /> : null}
          </>
        );
        return (
          <li key={m.id}>
            {editable ? (
              <Link href={`/mitglieder/${m.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2 active:bg-surface-2 sm:px-5">
                {content}
              </Link>
            ) : (
              <div className="flex min-h-14 items-center gap-3 px-4 py-2 sm:px-5">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function MitgliederPage() {
  const me = await requireMember();
  const members = await listMembers(me.isAdmin);
  const active = members.filter((m) => m.active);
  const inactive = members.filter((m) => !m.active);
  const schnalzer = active.filter((m) => m.memberType === "schnalzer");
  const coaches = active.filter((m) => m.memberType === "coach");
  const keyProblem = me.isAdmin ? secretKeyProblem() : null;

  return (
    <>
      <PageHeader
        title="Mitglieder"
        subtitle={`${schnalzer.length} Schnalzer · ${coaches.length} Coach`}
        action={
          me.isAdmin ? (
            <Link
              href="/mitglieder/neu"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-forest px-4 text-[15px] font-semibold"
            >
              <PlusIcon className="size-5" />
              Neu
            </Link>
          ) : null
        }
      />
      <div className="flex flex-col gap-4">
        {keyProblem ? (
          <Notice>
            <strong>Noch nicht ganz eingerichtet:</strong> {keyProblem}. Ohne ihn kannst du keine Mitglieder anlegen,
            Passwörter zurücksetzen oder Konten sperren.
          </Notice>
        ) : null}
        {coaches.length > 0 ? (
          <Card title="Coach">
            <MemberList members={coaches} editable={me.isAdmin} />
          </Card>
        ) : null}
        <Card title={`Schnalzer (${schnalzer.length})`}>
          {schnalzer.length ? (
            <MemberList members={schnalzer} editable={me.isAdmin} />
          ) : (
            <p className="text-[15px] text-muted">Noch keine Schnalzer angelegt.</p>
          )}
        </Card>
        {inactive.length > 0 && me.isAdmin ? (
          <Card title={`Deaktiviert (${inactive.length})`}>
            <MemberList members={inactive} editable />
          </Card>
        ) : null}
      </div>
    </>
  );
}
