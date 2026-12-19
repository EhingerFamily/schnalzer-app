import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { getActiveMembers } from "@/lib/availability/queries";
import { requireMember } from "@/lib/auth";
import { todayInVienna } from "@/lib/time";
import { AbsenceForm } from "./absence-form";

export const metadata: Metadata = { title: "Abwesenheit" };

export default async function AbwesenheitPage({ searchParams }: PageProps<"/verfuegbarkeit/abwesenheit">) {
  const me = await requireMember();
  const sp = await searchParams;
  const fuer = typeof sp.fuer === "string" ? sp.fuer : "";
  let forId = me.id;
  let forName: string | null = null;
  if (me.isAdmin && fuer && fuer !== me.id) {
    const t = (await getActiveMembers()).find((m) => m.id === fuer);
    if (t) {
      forId = t.id;
      forName = t.displayName;
    }
  }
  const back = `/verfuegbarkeit${forId === me.id ? "" : `?fuer=${forId}`}`;

  return (
    <>
      <PageHeader
        title="Abwesenheit"
        subtitle={forName ? `für ${forName}` : "Urlaub, Dienstreise, krank"}
        back={{ href: back, label: "Verfügbarkeit" }}
      />
      <Card>
        <AbsenceForm profileId={forId} today={todayInVienna()} />
      </Card>
    </>
  );
}
