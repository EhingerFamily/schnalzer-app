import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRightIcon, UsersIcon } from "@/components/icons";
import { Card, PageHeader } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getGroupSettings } from "@/lib/data";
import { PushSetup } from "./push-setup";
import { SettingsForm } from "./settings-form";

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
  const [me, settings] = await Promise.all([requireMember(), getGroupSettings()]);

  return (
    <>
      <PageHeader title="Einstellungen" subtitle={me.isAdmin ? "Gruppe verwalten" : "Regeln der Gruppe"} />
      <div className="flex flex-col gap-4">
        <Card title="Gruppe">
          {!settings ? (
            <p className="text-[15px] text-muted">Einstellungen konnten nicht geladen werden.</p>
          ) : me.isAdmin ? (
            <SettingsForm settings={settings} />
          ) : (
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
          )}
        </Card>

        {me.isAdmin ? <PushSetup /> : null}

        <Link
          href="/mitglieder"
          className="flex min-h-16 items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface px-4 active:bg-surface-2 sm:px-5"
        >
          <UsersIcon className="size-5 text-forest-ink" />
          <span className="flex-1">
            <span className="block text-[15px] font-medium">Mitglieder</span>
            <span className="block text-sm text-muted">
              {me.isAdmin ? "Anlegen, Rollen, Passwörter, deaktivieren" : "Wer ist in der Pass"}
            </span>
          </span>
          <ChevronRightIcon className="size-5 text-muted" />
        </Link>
      </div>
    </>
  );
}
