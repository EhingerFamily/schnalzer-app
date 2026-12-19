import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { getSeasonsWithEvents } from "@/lib/data";
import { seasonDates, seasonStartYearFor, type IsoDate } from "@/lib/season";
import { formatDay, formatVienna, todayInVienna } from "@/lib/time";

export const metadata: Metadata = { title: "Saison" };

const EVENT_LABEL: Record<string, string> = {
  silvester: "Silvester",
  gemeinde: "Gemeinde",
  preis: "Preis",
  gaudi: "Gaudi",
};

function jaenner(s: string) {
  return s.replace("Januar", "Jänner");
}

export default async function SaisonPage() {
  const seasons = await getSeasonsWithEvents();
  const currentYear = seasonStartYearFor(todayInVienna() as IsoDate);
  const preview = [1, 2, 3].map((i) => seasonDates(currentYear + i));

  return (
    <>
      <PageHeader title="Saison" subtitle="Vom 26. Dezember bis zum Preisschnalzen" />

      <div className="flex flex-col gap-4">
        {seasons.length === 0 ? (
          <Card>
            <p className="text-[15px] text-muted">Noch keine Saison angelegt.</p>
          </Card>
        ) : (
          seasons.map((s) => (
            <Card key={s.id} title={`Saison ${s.label}`}>
              <p className="mb-3 text-sm text-muted">
                {formatDay(s.starts_on, "d. MMMM yyyy")} bis {formatDay(s.ends_on, "d. MMMM yyyy")}
              </p>
              <ul className="flex flex-col divide-y divide-line">
                {s.events.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">{e.title}</p>
                      <p className="text-sm text-muted">
                        {jaenner(formatVienna(e.start, "EEEE, d. MMMM yyyy"))}
                        {e.all_day ? "" : ` · ${formatVienna(e.start, "HH:mm")} Uhr`}
                      </p>
                    </div>
                    <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-medium text-gold">
                      {EVENT_LABEL[e.type] ?? e.type}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ))
        )}

        <Card title="Vorschau kommende Saisonen">
          <p className="mb-3 text-sm text-muted">Automatisch berechnet aus dem Ostertermin.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px]">
              <thead className="text-sm text-muted">
                <tr>
                  <th className="py-2 pr-4 font-medium">Saison</th>
                  <th className="py-2 pr-4 font-medium">Gemeindeschnalzen</th>
                  <th className="py-2 font-medium">Preisschnalzen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((p) => (
                  <tr key={p.label}>
                    <td className="py-2.5 pr-4 font-medium">{p.label}</td>
                    <td className="py-2.5 pr-4">{formatDay(p.gemeindeschnalzen, "d. MMMM yyyy")}</td>
                    <td className="py-2.5">{formatDay(p.preisschnalzen, "d. MMMM yyyy")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
