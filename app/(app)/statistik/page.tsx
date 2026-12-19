import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Statistik" };

export default function StatistikPage() {
  return (
    <>
      <PageHeader title="Statistik" />
      <ComingSoon phase={6}>
        Trainings pro Saison, Teilnahmen pro Mitglied, Trainings mit und ohne Coach, Absagen und der Vergleich mit
        früheren Saisonen.
      </ComingSoon>
    </>
  );
}
