/**
 * Passwörter für neue Mitglieder und beim Zurücksetzen.
 * Gut vorlesbar und am Handy leicht abzutippen, z. B. "Goassl-Platz-4821".
 */
export const MIN_PASSWORD_LENGTH = 8;

const WORDS = [
  "Goassl", "Peitsche", "Schnalzer", "Pass", "Platz", "Stern", "Wiese", "Berg",
  "Bach", "Tanne", "Hof", "Glocke", "Winter", "Schnee", "Kerze", "Sonne",
  "Brezn", "Fasching", "Laterne", "Kogel", "Hias", "Rodel", "Ofen", "Krapfen",
];

function randomInt(max: number): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0] % max;
}

export function generatePassword(): string {
  const a = WORDS[randomInt(WORDS.length)];
  let b = WORDS[randomInt(WORDS.length)];
  while (b === a) b = WORDS[randomInt(WORDS.length)];
  const n = String(1000 + randomInt(9000));
  return `${a}-${b}-${n}`;
}

/** Fehlermeldung oder null, wenn das Passwort passt. */
export function checkPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `Das Passwort braucht mindestens ${MIN_PASSWORD_LENGTH} Zeichen.`;
  if (password.length > 72) return "Das Passwort darf höchstens 72 Zeichen haben.";
  if (password.trim() !== password) return "Das Passwort darf nicht mit Leerzeichen beginnen oder enden.";
  return null;
}
