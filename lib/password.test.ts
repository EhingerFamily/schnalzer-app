import { describe, expect, it } from "vitest";
import { checkPassword, generatePassword } from "./password";

describe("generatePassword", () => {
  it("erzeugt gültige, unterschiedliche Passwörter", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword();
      expect(pw).toMatch(/^[A-Za-z]+-[A-Za-z]+-\d{4}$/);
      expect(checkPassword(pw)).toBeNull();
      seen.add(pw);
    }
    expect(seen.size).toBeGreaterThan(40);
  });
});

describe("checkPassword", () => {
  it("lehnt zu kurze und Leerzeichen am Rand ab", () => {
    expect(checkPassword("kurz")).toContain("mindestens");
    expect(checkPassword(" langespasswort")).toContain("Leerzeichen");
    expect(checkPassword("x".repeat(73))).toContain("höchstens");
    expect(checkPassword("Goassl-Hof-1234")).toBeNull();
  });
});
