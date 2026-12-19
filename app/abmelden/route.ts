import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

/**
 * Meldet ab und schickt zur Login-Seite. Wird z. B. aufgerufen, wenn ein
 * Konto deaktiviert wurde, während jemand noch angemeldet war.
 */
export async function GET(request: NextRequest) {
  const grund = request.nextUrl.searchParams.get("grund");
  const target = new URL("/login", request.url);
  if (grund === "inaktiv" || grund === "profil") target.searchParams.set("hinweis", grund);
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  return NextResponse.redirect(target);
}
