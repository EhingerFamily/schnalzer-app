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

type MemberLookup =
  | { status: "ok"; member: CurrentMember }
  | { status: "logged-out" | "no-profile" | "inactive" }
  | { status: "error"; code: string };

/**
 * Sucht das Profil des eingeloggten Logins. Unterscheidet „nicht eingeloggt“,
 * „eingeloggt, aber kein Profil“ und „deaktiviert“. Ein Datenbankfehler wird
 * mit Fehlercode gemeldet (ohne abzumelden), damit man die Ursache sieht.
 * Wird pro Anfrage nur einmal aus der Datenbank gelesen.
 */
const lookupMember = cache(async (): Promise<MemberLookup> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return { status: "logged-out" };

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, display_name, email, member_type, is_admin, active")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Profil konnte nicht gelesen werden:", error.code, error.message);
    return { status: "error", code: error.code || "unbekannt" };
  }
  if (!profile) {
    console.error("Kein Profil für eingeloggten Benutzer", userId);
    return { status: "no-profile" };
  }
  if (!profile.active) return { status: "inactive" };

  return {
    status: "ok",
    member: {
      id: profile.id,
      displayName: profile.display_name,
      email: profile.email,
      memberType: profile.member_type,
      isAdmin: profile.is_admin,
    },
  };
});

/** Das eingeloggte, aktive Mitglied oder null. */
export async function getCurrentMember(): Promise<CurrentMember | null> {
  const result = await lookupMember();
  return result.status === "ok" ? result.member : null;
}

/** Für Seiten und Aktionen, die ein aktives Mitglied brauchen. */
export async function requireMember(): Promise<CurrentMember> {
  const result = await lookupMember();
  if (result.status === "ok") return result.member;
  if (result.status === "inactive") redirect("/abmelden?grund=inaktiv");
  if (result.status === "no-profile") redirect("/abmelden?grund=profil");
  if (result.status === "error") redirect(`/login?hinweis=dbfehler&code=${encodeURIComponent(result.code)}`);
  redirect("/login");
}

/** Für Seiten und Aktionen, die nur Administratoren dürfen. */
export async function requireAdmin(): Promise<CurrentMember> {
  const member = await requireMember();
  if (!member.isAdmin) redirect("/dashboard");
  return member;
}

/** Coach und Admins bestätigen, ändern und sagen Trainings ab */
export function canManageTrainings(member: CurrentMember): boolean {
  return member.isAdmin || member.memberType === "coach";
}

/** Vorname für Begrüßungen */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}
