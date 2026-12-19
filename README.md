# Schnalzer-App · Pass Anthering IV

Web-App zur Trainingsplanung unserer Schnalzer-Pass: Jedes Mitglied trägt seine Verfügbarkeit ein, die App findet Termine mit mindestens 9 Schnalzern (bevorzugt mit Coach) und verwaltet die Saison vom 26. Dezember bis zum Preisschnalzen.

**Technik:** Next.js 16 · React · TypeScript · Tailwind CSS 4 · Supabase (Datenbank + Login) · Vercel · PWA

## Stand: Phase 1 (Grundgerüst)

| Bereich | Stand |
| --- | --- |
| Datenbank (12 Tabellen) inkl. Sicherheitsregeln | fertig, getestet |
| Testdaten: 10 Schnalzer, 1 Coach, Saison 2026/27 | fertig |
| Saisonberechnung (Ostern → Fasching → Gemeinde-/Preisschnalzen) | fertig, mit Tests |
| Dunkles Design, Navigation (Handy + PC), 7 Menüpunkte | fertig |
| Login mit E-Mail und Passwort | Grundfunktion fertig, Einladungen folgen in Phase 2 |
| Dashboard, Saison, Einstellungen | zeigen echte Daten aus der Datenbank (nur lesen) |
| Kalender, Verfügbarkeit, Trainings, Statistik | Platzhalter, folgen in Phase 3, 4 und 6 |

## Einrichtung auf deinem Windows-PC

Voraussetzung: Node.js, Git und Visual Studio Code sind installiert (siehe Phase-1-Plan, Schritte 1 bis 4).

### 1. Projekt holen

PowerShell öffnen und eingeben:

```powershell
mkdir C:\Projekte
cd C:\Projekte
git clone https://github.com/EhingerFamily/schnalzer-app.git
cd schnalzer-app
npm install
```

### 2. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) mit GitHub anmelden.
2. **New project**: Name `schnalzer-app`, Region **Central EU (Frankfurt)**, ein starkes Datenbank-Passwort erzeugen und in deinem Passwort-Manager speichern.
3. Warten, bis das Projekt bereit ist (ca. 2 Minuten).

### 3. Zugangsdaten eintragen

1. In VS Code den Ordner öffnen: in der PowerShell `code .` eingeben.
2. Die Datei `.env.example` kopieren und die Kopie `.env.local` nennen.
3. In Supabase links unten auf **Project Settings** → **API Keys** gehen und eintragen:
   - **Project URL** → bei `NEXT_PUBLIC_SUPABASE_URL=`
   - **Publishable key** (beginnt mit `sb_publishable_`) → bei `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=`
   - **Secret key** (beginnt mit `sb_secret_`) → bei `SUPABASE_SECRET_KEY=` (wird erst ab Phase 2 gebraucht)
4. Speichern. Die Datei `.env.local` wird nie zu GitHub hochgeladen. Schick die Schlüssel niemandem, auch nicht im Chat.

### 4. Datenbank einrichten

In der PowerShell im Projektordner:

```powershell
npx supabase login
npx supabase link --project-ref DEINE-PROJEKT-ID
npx supabase db push --remote --include-seed
```

- `login` öffnet den Browser, dort bestätigen.
- Die Projekt-ID ist der Teil der Project URL vor `.supabase.co`, z. B. bei `https://abcdefgh.supabase.co` ist sie `abcdefgh`.
- `link` fragt nach dem Datenbank-Passwort aus Schritt 2.
- `db push` legt alle Tabellen und Regeln an und spielt die Testdaten ein. `--include-seed` kannst du weglassen, wenn du keine Testdaten willst.

### 5. Deinen eigenen Login anlegen

1. In Supabase links auf **Authentication** → **Users** → **Add user** → **Create new user**.
2. Deine E-Mail-Adresse und ein Passwort eingeben, Haken bei **Auto Confirm User** setzen.
3. Links auf **SQL Editor**, folgendes einfügen (mit deiner E-Mail und deinem Namen) und **Run** klicken:

```sql
update public.profiles
set is_admin = true, display_name = 'Andi'
where email = 'deine@email.at';
```

Damit bist du Administrator. Ab Phase 2 lädst du die anderen Mitglieder direkt in der App ein.

### 6. App starten

```powershell
npm run dev
```

Dann im Browser [http://localhost:3000](http://localhost:3000) öffnen und mit deiner E-Mail und deinem Passwort anmelden. Beenden mit `Strg + C`.

## Testdaten

`supabase/seed.sql` legt 10 Schnalzer und den Coach (Georg Aigner) mit E-Mail-Adressen auf `@example.com` an. Diese Testmitglieder **haben kein Passwort und können sich nicht einloggen**, sie füllen nur Kalender und Terminfindung mit Leben. Eingebaut sind bewusst Sonderfälle: Dienstag und Donnerstag sind nur 9 Schnalzer und kein Coach da, in der Woche vom 4. bis 10. Jänner 2027 ist der Coach auf Urlaub.

Testmitglieder später wieder entfernen (SQL Editor):

```sql
delete from auth.users where email like '%@example.com';
```

## Befehle

| Befehl | Was er tut |
| --- | --- |
| `npm run dev` | App lokal starten (http://localhost:3000) |
| `npm test` | Automatische Tests ausführen |
| `npm run lint` | Code auf typische Fehler prüfen |
| `npm run build` | Fertige Version bauen (macht Vercel automatisch) |

## Ordnerstruktur

```
app/                  Seiten
  (auth)/login        Anmelden
  (app)/dashboard …   die sieben Bereiche der App
  manifest.ts         PWA (App auf dem Home-Bildschirm)
components/           Bausteine: Navigation, Karten, Icons
lib/
  season/             Saisonberechnung + Tests
  time/               Zeitzone Europe/Vienna + Tests
  supabase/           Verbindung zur Datenbank
  scheduling/         Terminfindung (Phase 4)
supabase/
  migrations/         Datenbankschema und Sicherheitsregeln als SQL
  seed.sql            Testdaten
docs/decisions.md     Technische Entscheidungen
proxy.ts              Prüft bei jedem Aufruf, ob man eingeloggt ist
```

## Audioanalyse (Schnalzer Pro)

Im Ordner [`analyse/`](analyse/) liegt die Python-Software, die Trainingsaufnahmen
auswertet: Sie erkennt die Knaller, ordnet sie den Schnalzern 1–9 und den Runden
1–11 zu und zeigt, wer zu früh, zu spät oder zu leise war. Einrichtung und Bedienung:
[analyse/README.md](analyse/README.md).
