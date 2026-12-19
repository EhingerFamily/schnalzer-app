# Technische Entscheidungen

Kurz festgehalten, warum etwas so gebaut ist. Neueste Einträge oben.

## 2026-12-19 · Phase 2

**Keine Datenbankänderung nötig.** Das Phase-1-Schema reicht. Neue Mitglieder legt die App über die Supabase-Admin-Schnittstelle an (`lib/supabase/admin.ts`, Secret Key, nur in Server-Aktionen nach `requireAdmin()`); der bestehende Trigger erzeugt das Profil.

**Deaktivieren = Profil inaktiv + Login gesperrt.** `profiles.active = false` sperrt alle Daten über RLS, zusätzlich wird der Login in Supabase gesperrt (`ban_duration`). Wer noch angemeldet ist, wird beim nächsten Seitenaufruf über `/abmelden` hinausgeleitet. Gelöscht wird niemand, damit die Trainingshistorie erhalten bleibt. Admins können sich selbst weder deaktivieren noch das Admin-Recht nehmen.

**Passwörter.** Admins vergeben ein erstes Passwort (Vorschlag wie `Goassl-Kogel-4821`) und teilen es übers Handy-Teilen-Menü (z. B. WhatsApp). Mitglieder ändern es unter „Mein Konto“. Mindestens 8 Zeichen.

**Dashboard rechnet mit zwei Wochen.** Diese und nächste Kalenderwoche (Mo–So, Wiener Zeit). „Fehlt“ heißt: in dieser Woche gar nichts eingetragen.

**Logo.** Andis alte Schnalzer-Grafik wurde mit potrace nachgezogen und geglättet (`public/brand/schnalzer.svg`) und liegt auf papierfarbenem Grund, damit sie im dunklen Design wie im Original wirkt.

## 2026-12-19 · Anmeldung mit Benutzername

Auf Andis Wunsch melden sich Mitglieder mit **Benutzername + Passwort** an, ohne E-Mail. Supabase Auth braucht intern eine E-Mail, deshalb wird `sepp` auf `sepp@anthering4.example.com` abgebildet (`lib/username.ts`). `example.com` ist eine reservierte Domain, dort kommt nie Post an. Gibt jemand eine echte Adresse mit `@` ein, wird die direkt verwendet. Folge: kein „Passwort vergessen“ per Mail, ein Admin setzt Passwörter zurück (Phase 2, über den Secret Key). Die Einladung per E-Mail aus dem Phase-1-Plan entfällt; Admins legen Mitglieder in der App an.

## 2026-12-19 · Phase 1

**Next.js 16 ohne `cacheComponents`.** Fast jede Seite zeigt Daten des eingeloggten Mitglieds und wird pro Anfrage frisch erzeugt. Das Caching-Modell von `cacheComponents` brächte hier kaum Vorteile, aber deutlich mehr Komplexität (Suspense-Grenzen um jeden Login-Zugriff).

**Login: Einladung + Passwort.** Kein öffentliches Registrieren (`enable_signup = false`). Admins laden per E-Mail ein, das Mitglied setzt einmal ein Passwort. Magic Links sind in iPhone-PWAs umständlich, weil der Link im Safari statt in der App aufgeht.

**Sitzung über `proxy.ts`.** Next.js 16 nennt Middleware jetzt Proxy. Sie erneuert bei jedem Aufruf die Supabase-Sitzung (`getClaims`) und leitet Nicht-Eingeloggte zu `/login`. Fehlen die Zugangsdaten, kommt statt eines Fehlers die Seite `/einrichtung`.

**Zeitintervalle als `tstzrange`.** Verfügbarkeiten, Veranstaltungen und Trainings sind echte Intervalle in UTC, halboffen `[Beginn, Ende)`. So prüft die Datenbank selbst, dass sich die Zeitfenster eines Mitglieds nicht überlappen und bestätigte Trainings nicht kollidieren (Exclusion Constraints mit `btree_gist`). Angezeigt wird immer in Europe/Vienna (`lib/time`, `date-fns-tz`).

**Nicht eingetragen = nicht verfügbar.** Es gibt keinen Datensatz für „offen“. `unavailable` wird nur gespeichert, wenn jemand ausdrücklich absagt (z. B. Urlaub), damit man „sagt ab“ von „hat sich nicht gemeldet“ unterscheiden kann.

**Sicherheit mit Row Level Security.** Jede Tabelle hat RLS. Besucher ohne Login haben keinen Zugriff. Mitglieder lesen die Gruppendaten und ändern nur ihre eigene Verfügbarkeit. Coach und Admin bestätigen Trainings, tragen Anwesenheit ein und schreiben Mitteilungen. Nur Admins verwalten Mitglieder, Einstellungen und Saisonen. Ein Trigger verhindert, dass sich jemand selbst zum Admin macht, und dass der letzte Admin entfernt wird. Vorschläge und Benachrichtigungen schreibt nur der Server mit dem Secret Key.

**`is_admin` getrennt von `member_type`.** Ein Schnalzer oder der Coach kann zusätzlich Admin sein, und es kann mehrere Admins geben.

**Saisonberechnung doppelt (SQL + TypeScript).** Die Datenbankfunktion `create_season(jahr)` legt Saison und Veranstaltungen an, `lib/season` rechnet dasselbe für Anzeige und Tests. Faschingssonntag = Ostersonntag − 49 Tage, Preisschnalzen − 7, Gemeindeschnalzen − 14. Gemeinde- und Preisschnalzen werden als ganztägig angelegt (Uhrzeit noch unbekannt), Silvesterschnalzen 15:00–16:00.

**Festgelegte Standardwerte (änderbar in `group_settings`):** Trainings zwischen 08:00 und 22:00, 15-Minuten-Raster, Woche Montag bis Sonntag, 2–3 Trainings pro Woche, 90 Minuten, mindestens 9 Schnalzer.

**Datenbank-Typen.** Die TypeScript-Typen der Tabellen werden in Phase 2 mit `supabase gen types` aus dem echten Projekt erzeugt; bis dahin sind die Abfragen ungetypt.
