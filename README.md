# Schnalzer-App · Pass Anthering IV

Web-App zur Trainingsplanung unserer Schnalzer-Pass: Jedes Mitglied trägt seine Verfügbarkeit ein, die App findet Termine mit mindestens 9 Schnalzern (bevorzugt mit Coach) und verwaltet die Saison vom 26. Dezember bis zum Preisschnalzen.

**Technik:** Next.js 16 · React · TypeScript · Tailwind CSS 4 · Supabase (Datenbank + Login) · Vercel · PWA

## Stand: Phase 2 (Grundanwendung)

| Bereich | Stand |
| --- | --- |
| Datenbank (12 Tabellen) inkl. Sicherheitsregeln | fertig, getestet |
| Testdaten: 10 Schnalzer, 1 Coach, Saison 2026/27 | fertig |
| Saisonberechnung (Ostern → Fasching → Gemeinde-/Preisschnalzen) | fertig, mit Tests |
| Dunkles Design, Navigation (Handy + PC), 7 Menüpunkte | fertig |
| Login mit Benutzername und Passwort, „Mein Konto“ (Name, Passwort ändern) | fertig |
| Mitgliederverwaltung: anlegen, Rollen, Admin, deaktivieren, Passwort zurücksetzen | fertig (braucht `SUPABASE_SECRET_KEY`) |
| Dashboard mit eigener Verfügbarkeit, Vorschlägen, Admin-Übersicht | fertig |
| Einstellungen der Gruppe ändern (Admin) | fertig |
| Logo: Schnalzer-Grafik als Piktogramm und App-Symbol | fertig |
| Kalender und Verfügbarkeit (Phase 3), Terminvorschläge und Trainings (Phase 4), Saison (Phase 5) | fertig |
| Anwesenheit, Trainingshistorie, Statistik, Saisonvergleich | fertig (Phase 6) |
| Benachrichtigungen (Glocke), Mitteilungen, Push, täglicher Lauf | fertig (Phase 6, Push braucht `VAPID_*` und `CRON_SECRET`) |
| Als App installierbar (PWA), Offline-Seite | fertig (Phase 6) |

## Einrichtung ganz im Browser (ohne Installation)

Du brauchst nur einen Browser. Der Code liegt auf GitHub, die Datenbank bei Supabase, die App läuft bei Vercel.

### 1. Supabase-Projekt anlegen

1. Auf [supabase.com](https://supabase.com) → **Start your project** → **Continue with GitHub**.
2. **New project**: Name `schnalzer-app`, Region **Central EU (Frankfurt)**, bei Database Password **Generate a password** klicken und das Passwort im Passwort-Manager speichern.
3. **Create new project**, ca. 2 Minuten warten.

### 2. Datenbank einrichten

1. Auf GitHub die Datei [`supabase/setup.sql`](supabase/setup.sql) öffnen und rechts oben auf das Symbol **Copy raw file** klicken.
2. In Supabase links auf **SQL Editor** → **New query**, mit Strg + V einfügen, **Run** klicken.
3. Falls Supabase vor „destructive operations“ warnt: **Run this query** bestätigen (das betrifft nur die Testdaten).
4. Unten muss „Success. No rows returned“ stehen.

Diese Datei nur **einmal** in einem neuen Projekt ausführen. Spätere Änderungen an der Datenbank kommen als eigene, kleine SQL-Dateien.

### 3. Deinen eigenen Login anlegen

Angemeldet wird mit **Benutzername und Passwort**. Intern braucht Supabase eine E-Mail-Adresse, darum hängt man an den Benutzernamen `@anthering4.example.com` an. An diese Adresse wird nie eine Mail geschickt.

1. In Supabase links **Authentication** → **Users** → **Add user** → **Create new user**.
2. Bei Email `andi@anthering4.example.com` eintragen (statt `andi` jeden Benutzernamen möglich: Kleinbuchstaben, Ziffern, Punkt), ein Passwort wählen, Haken bei **Auto Confirm User**, **Create user**.
3. **SQL Editor** → **New query**, einfügen, **Run**:

```sql
update public.profiles
set is_admin = true, display_name = 'Andi'
where email = 'andi@anthering4.example.com';
```

In der App meldest du dich dann mit Benutzername `andi` und deinem Passwort an. Eine echte E-Mail-Adresse funktioniert ebenfalls, wenn du lieber die verwendest.

Ohne E-Mail gibt es kein „Passwort vergessen“. Passwörter setzt ein Admin zurück, ab Phase 2 direkt in der App.

### 4. App bei Vercel veröffentlichen

1. In Supabase **Project Settings** öffnen und diese Werte bereithalten (nur kopieren, niemandem schicken):
   - **Data API** → **Project URL**
   - **API Keys** → **Publishable key** (`sb_publishable_…`)
   - **API Keys** → **Secret key** (`sb_secret_…`)
2. Auf [vercel.com](https://vercel.com) → **Sign Up** → **Hobby** → **Continue with GitHub**.
3. **Add New…** → **Project** → bei `schnalzer-app` auf **Import** (falls das Repository fehlt: **Adjust GitHub App Permissions** und `schnalzer-app` freigeben).
4. **Environment Variables** aufklappen und drei Einträge anlegen:

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SUPABASE_SECRET_KEY` | Secret key |

5. **Deploy** klicken, ca. 1 Minute warten, dann **Continue to Dashboard** → oben **Visit**. Die Adresse (z. B. `schnalzer-app-xyz.vercel.app`) ist deine App.
6. Zurück in Supabase: **Authentication** → **URL Configuration** → bei **Site URL** deine Vercel-Adresse eintragen (mit `https://`) und **Save**. Das braucht es später für die Einladungsmails.

Ab jetzt baut Vercel bei jeder Änderung auf GitHub automatisch die neue Version.

**Push und täglicher Lauf (Phase 6):** In der App als Admin unter **Einstellungen → Benachrichtigungen einrichten** stehen die drei fehlenden Werte (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`) zum Kopieren. In Vercel unter **Settings → Environment Variables** anlegen und neu deployen. Vercel ruft dann täglich `/api/cron/taeglich` auf (siehe `vercel.json`).

**Erinnerung 30 Minuten vor dem Training:** läuft über einen Zeitplan in Supabase (`supabase/migrations/20261226170000_training_reminder.sql`, in `setup.sql` enthalten). Hat die App eine andere Adresse als `schnalzer-app.vercel.app`, die Adresse in dieser Datei anpassen. Ob der Zeitplan läuft, zeigt Supabase unter **Integrations → Cron**.

### Am Handy installieren

- **iPhone:** Adresse in Safari öffnen → Teilen-Symbol → **Zum Home-Bildschirm**.
- **Android:** In Chrome öffnen → Menü ⋮ → **App installieren**.

## Für Entwickler: lokal starten

```bash
npm install
cp .env.example .env.local   # Werte eintragen
npm run dev                  # http://localhost:3000
```

Datenbank per CLI statt SQL Editor: `npx supabase link --project-ref <id>` und `npx supabase db push --remote --include-seed`. Nach Änderungen an Migrationen oder Seed `npm run setup-sql` ausführen, damit `supabase/setup.sql` aktuell bleibt.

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
| `npm run setup-sql` | `supabase/setup.sql` neu erzeugen |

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
  setup.sql           alles in einer Datei für den SQL Editor (erzeugt)
docs/decisions.md     Technische Entscheidungen
proxy.ts              Prüft bei jedem Aufruf, ob man eingeloggt ist
```

## Audioanalyse (Schnalzer Pro)

Die Software zur Auswertung von Trainingsaufnahmen (Knaller erkennen, Schnalzer 1–9
zuordnen, Fehler im Takt finden) hat ein eigenes Repository:
[EhingerFamily/schnalzer-pro](https://github.com/EhingerFamily/schnalzer-pro).
