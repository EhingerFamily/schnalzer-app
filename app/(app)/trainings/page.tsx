import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Trainings" };

export default function TrainingsPage() {
  return (
    <>
      <PageHeader title="Trainings" subtitle="Vorschläge und bestätigte Termine" />
      <ComingSoon phase={4}>
        Die App berechnet hier pro Kalenderwoche passende 90-Minuten-Termine mit mindestens 9 Schnalzern, bevorzugt mit
        Coach. Coach oder Admin bestätigen einen Vorschlag, dann wird er zum Training.
      </ComingSoon>
    </>
  );
}
