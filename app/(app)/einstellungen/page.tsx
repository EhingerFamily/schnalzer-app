import type { Metadata } from "next";
import { Card, ComingSoon, PageHeader } from "@/components/ui";
import { getGroupSettings, getMembers } from "@/lib/data";

export const metadata: Metadata = { title: "Einstellungen" };

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

export default async function EinstellungenPage() {
  const [settings, members] = await Promise.all([getGroupSettings(), getMembers()]);
  const schnalzer = members.filter((m) => m.member_type === "schnalzer");

  return (
    <>
      <PageHeader title="Einstellungen" subtitle="Gruppe und Mitglieder" />
      <div className="flex flex-col gap-4">
        <Card title="Gruppe">
          {settings ? (
            <dl className="divide-y divide-line text-[15px]">
              <Row label="Name" value={settings.group_name} />
              <Row label="Trainingsort" value={settings.training_location ?? "nicht festgelegt"} />
              <Row label="Trainingsdauer" value={`${settings.training_duration_min} Minuten`} />
              <Row label="Mindestbesetzung" value={`${settings.min_schnalzer} Schnalzer`} />
              <Row
                label="Trainings pro Woche"
                value={`${settings.trainings_per_week_min} bis ${settings.trainings_per_week_max}`}
              />
              <Row
                label="Trainingszeiten"
                value={`${settings.earliest_start.slice(0, 5)}–${settings.latest_end.slice(0, 5)} Uhr`}
              />
            </dl>
          ) : (
            <p className="text-[15px] text-muted">Einstellungen konnten nicht geladen werden.</p>
          )}
        </Card>

        <Card title={`Mitglieder (${schnalzer.length} Schnalzer)`}>
          <ul className="divide-y divide-line text-[15px]">
            {members.map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className={m.active ? "" : "text-muted line-through"}>{m.display_name}</span>
                <span className="flex gap-1.5 text-xs font-medium">
                  {m.member_type === "coach" ? (
                    <span className="rounded-full bg-forest px-2.5 py-1">Coach</span>
                  ) : null}
                  {m.is_admin ? <span className="rounded-full bg-surface-2 px-2.5 py-1 text-gold">Admin</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <ComingSoon phase={2}>
          Ändern der Einstellungen, Mitglieder einladen, Rollen vergeben und Konten deaktivieren.
        </ComingSoon>
      </div>
    </>
  );
}
