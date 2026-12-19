import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui";
import { jaenner } from "@/components/calendar";
import { currentSeasonEnd, getActiveMembers, getPlanningSettings, getRules } from "@/lib/availability/queries";
import { gridSlots } from "@/lib/availability";
import { requireMember } from "@/lib/auth";
import { formatDay, todayInVienna } from "@/lib/time";
import { deleteRule } from "../actions";
import { RuleForm } from "./rule-form";

export const metadata: Metadata = { title: "Regelmäßige Zeiten" };

const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export default async function RegelnPage({ searchParams }: PageProps<"/verfuegbarkeit/regeln">) {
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

  const [rules, settings] = await Promise.all([getRules(forId), getPlanningSettings()]);
  const today = todayInVienna();
  const seasonEnd = currentSeasonEnd(today);
  const slots = gridSlots(settings.grid);
  const ends = [...slots.slice(1), settings.grid.to];
  const back = `/verfuegbarkeit${forId === me.id ? "" : `?fuer=${forId}`}`;
  const active = rules.filter((r) => !r.validUntil || r.validUntil >= today);

  return (
    <>
      <PageHeader
        title="Regelmäßige Zeiten"
        subtitle={forName ? `für ${forName}` : "Einmal eintragen, gilt jede Woche"}
        back={{ href: back, label: "Verfügbarkeit" }}
      />
      <div className="flex flex-col gap-4">
        <Card title="Neue regelmäßige Zeit">
          <RuleForm profileId={forId} starts={slots} ends={ends} today={today} seasonEnd={seasonEnd} />
        </Card>

        <Card title="Eingetragen">
          {active.length === 0 ? (
            <p className="text-[15px] text-muted">Noch keine regelmäßigen Zeiten.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {active.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold">
                      {WEEKDAYS[r.weekday - 1]} <span className="tabular-nums">{r.startTime}–{r.endTime}</span>
                    </p>
                    <p className="text-sm text-muted">
                      {jaenner(
                        `${formatDay(r.validFrom, "d. MMM")} bis ${r.validUntil ? formatDay(r.validUntil, "d. MMM yyyy") : "offen"}`,
                      )}
                    </p>
                  </div>
                  <form action={deleteRule}>
                    <input type="hidden" name="rule_id" value={r.id} />
                    <input type="hidden" name="profile_id" value={forId} />
                    <button
                      type="submit"
                      className="min-h-11 rounded-xl border border-danger/50 px-4 text-sm font-medium text-danger hover:bg-danger/10"
                    >
                      Löschen
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm text-muted">
            Löschen entfernt alle künftigen Tage aus dieser Regel. Tage, die du einzeln geändert hast, bleiben.
          </p>
        </Card>
      </div>
    </>
  );
}
