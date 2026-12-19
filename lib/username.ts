/**
 * Anmeldung mit Benutzername statt E-Mail.
 *
 * Supabase verlangt intern eine E-Mail-Adresse. Wir bilden deshalb jeden
 * Benutzernamen auf eine Adresse unter einer reservierten Testdomain ab,
 * an die nie eine Mail geschickt wird:  "sepp" → "sepp@anthering4.example.com".
 * Wer eine echte E-Mail eingibt (mit @), meldet sich damit an.
 *
 * Folge: kein „Passwort vergessen“ per Mail – ein Admin setzt Passwörter zurück.
 */
export const USERNAME_EMAIL_DOMAIN = "anthering4.example.com";

/** Erlaubte Benutzernamen nach dem Vereinheitlichen: a–z, 0–9, Punkt, Bindestrich, Unterstrich */
const USERNAME_PATTERN = /^[a-z0-9](?:[a-z0-9._-]{0,30}[a-z0-9])?$/;

/** "Sepp Huber" → "sepp.huber", "Jürgen" → "juergen" */
export function normalizeUsername(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, ".");
}

export function isValidUsername(username: string): boolean {
  return USERNAME_PATTERN.test(username);
}

/**
 * Wandelt die Eingabe im Login-Feld in die Adresse für Supabase um.
 * Gibt null zurück, wenn die Eingabe kein gültiger Benutzername ist.
 */
export function toLoginEmail(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed.includes("@")) return trimmed.toLowerCase();
  const username = normalizeUsername(trimmed);
  return isValidUsername(username) ? `${username}@${USERNAME_EMAIL_DOMAIN}` : null;
}

/** Umgekehrt: Anzeige des Benutzernamens zu einer Supabase-Adresse. */
export function usernameFromEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const suffix = `@${USERNAME_EMAIL_DOMAIN}`;
  return email.toLowerCase().endsWith(suffix) ? email.slice(0, -suffix.length) : null;
}
