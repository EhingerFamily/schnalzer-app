import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSupabaseEnv } from "./env";

function check(url: string, key = "sb_publishable_abc") {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", key);
  return checkSupabaseEnv().map((p) => p.problem).join(" ");
}

afterEach(() => vi.unstubAllEnvs());

describe("checkSupabaseEnv", () => {
  it("akzeptiert eine richtige Project URL", () => {
    expect(check("https://abcdefgh.supabase.co")).toBe("");
    expect(check("https://abcdefgh.supabase.co/")).toBe("");
  });

  it("erkennt typische Verwechslungen", () => {
    expect(check("abcdefgh.supabase.co")).toContain("beginnt nicht mit https://");
    expect(check("postgresql://postgres:pw@db.abc.supabase.co:5432/postgres")).toContain("Datenbank-Verbindung");
    expect(check("sb_publishable_xyz")).toContain("Schlüssel statt der Adresse");
    expect(check('"https://abcdefgh.supabase.co"')).toContain("Anführungszeichen");
    expect(check("https://abcdefgh.supabase.co/rest/v1/")).toContain("hinter .supabase.co");
    expect(check("https://supabase.com/dashboard/project/abc")).toContain("hinter .supabase.co");
  });

  it("verrät nie den Wert", () => {
    expect(check("postgresql://postgres:geheim@db.abc.supabase.co:5432/postgres")).not.toContain("geheim");
  });

  it("erkennt vertauschte Schlüssel", () => {
    expect(check("https://abcdefgh.supabase.co", "sb_secret_abc")).toContain("Secret key");
  });
});
