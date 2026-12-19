import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { getSupabaseEnv } from "./env";

const PUBLIC_PATHS = ["/login", "/einrichtung"];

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
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);

  if (!loggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}
