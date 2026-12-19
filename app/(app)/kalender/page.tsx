import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Kalender" };

export default function KalenderPage() {
  return (
    <>
      <PageHeader title="Kalender" subtitle="Trainings, Veranstaltungen und Verfügbarkeit der Gruppe" />
      <ComingSoon phase={3}>
        Hier entsteht der gemeinsame Kalender mit Wochen- und Monatsansicht. Er zeigt bestätigte Trainings, alle
        Veranstaltungen und wie viele Schnalzer zu welcher Zeit können.
      </ComingSoon>
    </>
  );
}
