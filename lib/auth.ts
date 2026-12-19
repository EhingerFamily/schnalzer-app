import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export interface CurrentMember {
  id: string;
  displayName: string;
  memberType: "schnalzer" | "coach";
  isAdmin: boolean;
}

/**
 * Das eingeloggte Mitglied samt Profil. null, wenn nicht eingeloggt
 * oder (noch) kein aktives Profil existiert.
 * Wird pro Anfrage nur einmal aus der Datenbank gelesen.
 */
export const getCurrentMember = cache(async (): Promise<CurrentMember | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, display_name, member_type, is_admin, active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.active) return null;

  return {
    id: profile.id,
    displayName: profile.display_name,
    memberType: profile.member_type,
    isAdmin: profile.is_admin,
  };
});
