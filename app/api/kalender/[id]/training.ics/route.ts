import { getAppUrl } from "@/lib/app-url";
import { trainingIcs } from "@/lib/calendar";
import { parseRange } from "@/lib/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatVienna } from "@/lib/time";

/**
 * Kalenderdatei für ein bestätigtes Training.
 *
 * Bewusst ohne Login: Am iPhone öffnet nur Safari Kalenderdateien zuverlässig,
 * und Safari kennt die Anmeldung der installierten App nicht. Wer die zufällige
 * Kennung des Trainings hat, sieht nur Zeit und Ort, keine Namen und keine Notiz.
 */

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function message(text: string, status: number) {
  return new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

export async function GET(_request: Request, { params }: RouteContext<"/api/kalender/[id]/training.ics">) {
  const { id } = await params;
  if (!UUID.test(id)) return message("Dieses Training gibt es nicht.", 404);

  const db = createAdminClient();
  if (!db) return message("Der Kalender-Export ist noch nicht eingerichtet.", 503);

  const { data, error } = await db
    .from("trainings")
    .select("id, period, location, created_at, updated_at")
    .eq("id", id)
    .eq("status", "confirmed")
    .maybeSingle();
  if (error) {
    console.error("Training für Kalenderdatei lesen fehlgeschlagen:", error.code, error.message);
    return message("Das hat nicht geklappt. Bitte später noch einmal versuchen.", 500);
  }
  if (!data) return message("Dieses Training gibt es nicht oder es wurde abgesagt.", 404);

  const { start, end } = parseRange(data.period);
  const ics = trainingIcs({
    id: data.id,
    start,
    end,
    location: data.location,
    url: `${await getAppUrl()}/trainings/${data.id}`,
    createdAt: new Date(data.created_at),
    updatedAt: new Date(data.updated_at),
  });
  return new Response(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="Training-${formatVienna(start, "yyyy-MM-dd")}.ics"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
