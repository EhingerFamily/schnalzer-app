import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { usernameFromEmail } from "@/lib/username";

export interface MemberRow {
  id: string;
  displayName: string;
  email: string | null;
  /** Benutzername zum Anmelden: entweder der Kurzname oder die echte E-Mail */
  login: string | null;
  memberType: "schnalzer" | "coach";
  isAdmin: boolean;
  active: boolean;
  /** Nur für Admins sichtbar (braucht den Secret Key), sonst undefined */
  lastSignInAt?: string | null;
}

interface ProfileRecord {
  id: string;
  display_name: string;
  email: string | null;
  member_type: "schnalzer" | "coach";
  is_admin: boolean;
  active: boolean;
}

function toRow(p: ProfileRecord): MemberRow {
  return {
    id: p.id,
    displayName: p.display_name,
    email: p.email,
    login: usernameFromEmail(p.email) ?? p.email,
    memberType: p.member_type,
    isAdmin: p.is_admin,
    active: p.active,
  };
}

/** Sortierung: aktive vor inaktiven, Coach zuerst, dann nach Name */
function sortMembers(a: MemberRow, b: MemberRow) {
  if (a.active !== b.active) return a.active ? -1 : 1;
  if (a.memberType !== b.memberType) return a.memberType === "coach" ? -1 : 1;
  return a.displayName.localeCompare(b.displayName, "de");
}

export async function listMembers(withLoginInfo = false): Promise<MemberRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, email, member_type, is_admin, active");
  const rows = ((data ?? []) as ProfileRecord[]).map(toRow);

  if (withLoginInfo) {
    const admin = createAdminClient();
    if (admin) {
      const { data: users } = await admin.auth.admin.listUsers({ perPage: 200 });
      const byId = new Map((users?.users ?? []).map((u) => [u.id, u]));
      for (const row of rows) {
        const u = byId.get(row.id);
        row.lastSignInAt = u?.last_sign_in_at ?? null;
      }
    }
  }

  return rows.sort(sortMembers);
}

export async function getMember(id: string): Promise<MemberRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, display_name, email, member_type, is_admin, active")
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  const row = toRow(data as ProfileRecord);

  const admin = createAdminClient();
  if (admin) {
    const { data: u } = await admin.auth.admin.getUserById(id);
    row.lastSignInAt = u?.user?.last_sign_in_at ?? null;
  }
  return row;
}
