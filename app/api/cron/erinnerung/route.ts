import { NextResponse } from "next/server";
import { trainingReminderMessage } from "@/lib/notifications";
import { notify } from "@/lib/notifications/send";
import { withCurrentCoach } from "@/lib/scheduling/coach";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Db } from "@/lib/supabase/server";

/**
 * Erinnerung 30 Minuten vor dem Training, an alle aktiven Mitglieder.
 * Aufgerufen vom Zeitplan in Supabase (Migration 20261226170000_training_reminder.sql).
 *
 * Bewusst ohne CRON_SECRET, damit das Passwort nicht auch in der Datenbank
 * liegen muss: Die Adresse nimmt keine Eingaben an und verschickt nur, was
 * laut Datenbank gerade fällig ist, pro Training und Beginn genau einmal.
 * Ein fremder Aufruf kann also nichts auslösen, was nicht ohnehin käme.
 */

interface DueTraining {
  id: string;
  starts_at: string;
  ends_at: string;
  location: string | null;
  with_coach: boolean;
}

export async function POST() {
  const db = createAdminClient();
  if (!db) return NextResponse.json({ error: "SUPABASE_SECRET_KEY fehlt in Vercel" }, { status: 503 });

  const { data, error } = await db.rpc("claim_training_reminders");
  if (error) {
    console.error("Fällige Trainings lesen fehlgeschlagen:", error.code, error.message);
    return NextResponse.json({ error: "Fehler" }, { status: 500 });
  }

  const now = new Date();
  const due = await withCurrentCoach(
    ((data ?? []) as DueTraining[]).map((t) => ({
      id: t.id,
      start: new Date(t.starts_at),
      end: new Date(t.ends_at),
      location: t.location,
      withCoach: t.with_coach,
      status: "confirmed",
    })),
    db as unknown as Db,
  );
  for (const t of due) {
    const result = await notify(
      "all",
      trainingReminderMessage(t, now),
      // Nach Trainingsbeginn braucht die Erinnerung niemand mehr
      { ttlSeconds: Math.max(60, Math.round((t.start.getTime() - now.getTime()) / 1000)) },
    );
    console.log("Trainingserinnerung:", t.id, JSON.stringify(result));
  }
  return NextResponse.json({ ok: true });
}
