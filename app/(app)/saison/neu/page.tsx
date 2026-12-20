import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { requireAdmin } from "@/lib/auth";
import { addDays, todayInVienna } from "@/lib/time";
import { EventForm } from "../event-forms";

export const metadata: Metadata = { title: "Gaudischnalzen anlegen" };

export default async function NeuesGaudiPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Gaudischnalzen" subtitle="Termin für alle eintragen" back={{ href: "/saison", label: "Saison" }} />
      <Card>
        <EventForm
          values={{
            type: "gaudi",
            title: "Gaudischnalzen",
            date: addDays(todayInVienna(), 7),
            allDay: false,
            start: "14:00",
            end: "16:00",
            location: "",
            notes: "",
          }}
        />
      </Card>
      <p className="mt-3 px-1 text-sm text-muted">An dem Tag schlägt die App dann kein Training vor.</p>
    </>
  );
}
