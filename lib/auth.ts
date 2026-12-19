import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface CurrentMember {
  id: string;
  displayName: string;
  email: string | null;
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
    .select("id, display_name, email, member_type, is_admin, active")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || !profile.active) return null;

  return {
    id: profile.id,
    displayName: profile.display_name,
    email: profile.email,
    memberType: profile.member_type,
    isAdmin: profile.is_admin,
  };
});

/** Für Seiten und Aktionen, die ein aktives Mitglied brauchen. */
export async function requireMember(): Promise<CurrentMember> {
  const member = await getCurrentMember();
  if (!member) redirect("/abmelden?grund=inaktiv");
  return member;
}

/** Für Seiten und Aktionen, die nur Administratoren dürfen. */
export async function requireAdmin(): Promise<CurrentMember> {
  const member = await requireMember();
  if (!member.isAdmin) redirect("/dashboard");
  return member;
}

/** Vorname für Begrüßungen */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}
