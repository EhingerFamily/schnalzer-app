import { describe, expect, it } from "vitest";
import { isValidUsername, normalizeUsername, toLoginEmail, usernameFromEmail } from "./username";

describe("Benutzername", () => {
  it("bildet Benutzernamen auf die interne Adresse ab", () => {
    expect(toLoginEmail("andi")).toBe("andi@anthering4.example.com");
    expect(toLoginEmail("  Andi ")).toBe("andi@anthering4.example.com");
  });

  it("vereinheitlicht Umlaute und Leerzeichen", () => {
    expect(normalizeUsername("Jürgen Strasser")).toBe("juergen.strasser");
    expect(normalizeUsername("Größl")).toBe("groessl");
    expect(normalizeUsername("René")).toBe("rene");
  });

  it("lässt echte E-Mail-Adressen durch", () => {
    expect(toLoginEmail("Andi@Beispiel.at")).toBe("andi@beispiel.at");
  });

  it("lehnt ungültige Benutzernamen ab", () => {
    expect(toLoginEmail("")).toBeNull();
    expect(toLoginEmail("sepp!")).toBeNull();
    expect(isValidUsername(".sepp")).toBe(false);
    expect(isValidUsername("a".repeat(33))).toBe(false);
  });

  it("findet den Benutzernamen zur Adresse", () => {
    expect(usernameFromEmail("sepp@anthering4.example.com")).toBe("sepp");
    expect(usernameFromEmail("andi@beispiel.at")).toBeNull();
  });
});
