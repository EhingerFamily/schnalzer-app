import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Verfügbarkeit" };

export default function VerfuegbarkeitPage() {
  return (
    <>
      <PageHeader title="Meine Verfügbarkeit" subtitle="Wann kannst du trainieren?" />
      <ComingSoon phase={3}>
        Hier trägst du deine Zeiten per Fingertipp ein: verfügbar, nicht verfügbar oder offen. Wiederkehrende Zeiten
        (z. B. „jeden Dienstag 18–21 Uhr“) und Kopieren auf andere Wochen sind geplant. Nicht eingetragene Zeit zählt
        als nicht verfügbar.
      </ComingSoon>
    </>
  );
}
