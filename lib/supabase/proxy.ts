import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";

// /api/cron prüft selbst (CRON_SECRET), ein Login gibt es dort nicht.
// /api/kalender liefert Zeit und Ort eines Trainings an Safari, das die Anmeldung der App nicht kennt.
const PUBLIC_PATHS = ["/login", "/einrichtung", "/abmelden", "/api/cron", "/api/kalender"];

/**
 * Läuft vor jeder Seite: erneuert die Login-Sitzung und schickt
 * nicht eingeloggte Besucher zur Login-Seite.
 */
export async function updateSession(request: NextRequest) {
  const env = getSupabaseEnv();
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  // Noch keine Zugangsdaten eingetragen → Hinweisseite statt Fehler
  if (!env) {
    if (isPublic) return NextResponse.next({ request });
    return NextResponse.redirect(new URL("/einrichtung", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.url, env.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // Wichtig: zwischen createServerClient und getClaims keinen weiteren Code einfügen.
  let loggedIn = false;
  try {
    const { data } = await supabase.auth.getClaims();
    loggedIn = Boolean(data?.claims?.sub);
  } catch (error) {
    // Supabase nicht erreichbar oder Schlüssel ungültig: wie „nicht eingeloggt“ behandeln
    console.error("Sitzung konnte nicht geprüft werden:", error);
  }

  if (!loggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
