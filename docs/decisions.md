# Technische Entscheidungen

Kurz festgehalten, warum etwas so gebaut ist. Neueste Einträge oben.

## 2026-12-28 · Anzeige immer aktuell

**„Mit Coach“ geplanter Trainings wird live berechnet.** `trainings.with_coach` hielt nur den Stand beim Bestätigen fest. Trug der Coach seine Zeiten später ein, stand in Listen weiter „ohne Coach“, während die Trainingsseite darunter „kann“ zeigte. Jetzt rechnen alle Stellen aus der aktuellen Verfügbarkeit (`lib/scheduling/coach.ts`), auch die Coach-Wochenregel und die Erinnerung. Der gespeicherte Wert gilt erst ab dem Abschließen und wird dabei aktualisiert.

**Auffrischen beim Zurückkommen.** Die Daten kommen immer frisch vom Server, aber eine offene Seite blieb stehen, bis man sie neu öffnete. `RefreshOnReturn` lädt sie neu, wenn die App wieder in den Vordergrund kommt oder man zurückwischt. Ausnahme: „Tag eintragen“, damit angefangene Eingaben nicht mit einem neuen Stand vermischt werden.

## 2026-12-28 · Training in den eigenen Kalender

**Drei Knöpfe auf der Trainingsseite**, solange ein bestätigtes Training noch nicht begonnen hat. Google: vorausgefüllter Link. Apple: Kalenderdatei (.ics). Outlook: am Handy die Outlook-App (`ms-outlook://events/new`), weil die Outlook-Weblinks dort nicht zuverlässig aufgehen, am Computer die Kalenderdatei.

**Kalenderdatei ohne Login.** In der installierten App am iPhone lassen sich Kalenderdateien nicht zuverlässig öffnen. Die App übergibt sie deshalb an Safari (`x-safari-https://`), das die Anmeldung der App nicht kennt. `/api/kalender/<id>/training.ics` ist darum öffentlich, zeigt aber nur Zeit und Ort bestätigter Trainings, und die Kennung ist zufällig und nicht erratbar.

**Kein automatischer Abgleich.** Der Eintrag ist eine Kopie. Verschieben und Absagen meldet die App per Benachrichtigung, den Kalender passt jeder selbst an.

## 2026-12-26 · Erinnerung 30 Minuten vor dem Training

**Anstoß aus Supabase statt Vercel.** Vercel Cron läuft im Hobby-Tarif nur einmal am Tag und nur auf die Stunde genau. Deshalb sieht `pg_cron` in der Datenbank jede Minute nach und ruft per `pg_net` nur dann `/api/cron/erinnerung` auf, wenn ein Training ansteht. Die Adresse der App steht im Zeitplan `training-erinnerung`; ändert sie sich, muss er angepasst werden.

**An alle, genau einmal.** Alle aktiven Mitglieder samt Coach, nur bei bestätigten Trainings. `trainings.reminded_for` merkt sich den Beginn, für den schon erinnert wurde; ein verschobenes Training bekommt so eine neue Erinnerung.

**Ohne `CRON_SECRET`.** Die Adresse nimmt keine Eingaben an und verschickt nur, was laut Datenbank fällig ist. So muss kein Passwort in der Datenbank liegen.

## 2026-12-26 · Ladezeit

**Vercel-Funktionen in Dublin (`dub1`).** Die Supabase-Datenbank liegt in Irland (`eu-west-1`), Vercel rechnet ohne Angabe in Washington (`iad1`). Jede Abfrage lief dadurch über den Atlantik. Zieht die Datenbank um, muss `regions` in `vercel.json` mitziehen.

**Ladeanzeige.** `loading.tsx` erscheint sofort nach dem Antippen. Bereiche mit Unterseiten haben eine eigene, sonst fehlt sie beim Wechsel innerhalb des Bereichs. Beim Blättern (nur `?woche=` ändert sich) greift `loading.tsx` nicht, dort zeigt der Pfeil einen Kreis (`LinkPending`).

## 2026-12-21 · Phase 6: Historie, Statistik, Benachrichtigungen, PWA

**Keine Datenbankänderung nötig.** `training_attendance`, `announcements`, `notifications`, `push_subscriptions` und `training_suggestions` gibt es seit Phase 1.

**Anwesenheit statt „Abschließen“.** Nach Trainingsbeginn hakt Coach oder Admin ab, wer da war (vorausgefüllt aus der Verfügbarkeit, ohne Angaben alle). Speichern schließt das Training ab; nachträglich änderbar. „Mit Coach“ in Historie und Statistik zählt die erfasste Anwesenheit, sonst die Planung.

**Saison eines Trainings.** Trainings vor dem 26.12. haben keine `season_id`. Historie und Statistik ordnen sie der Saison zu, die innerhalb von 6 Wochen beginnt (`lib/stats`). Standard-Saison ist die laufende oder gleich beginnende.

**Statistik** (`/statistik`): Trainings und Stunden, Ø Beteiligung der Schnalzer, mit/ohne Coach, Absagen, Teilnahmen pro Mitglied, Saisonvergleich. Gezählt werden nur abgeschlossene Trainings; Teilnahmen nur, wo Anwesenheit erfasst ist.

**Benachrichtigungen.** Jede Meldung landet in `notifications` (Glocke oben, `/benachrichtigungen`) und, wo eingeschaltet, als Web-Push (`web-push`, VAPID). Geschrieben wird mit dem Secret Key (`lib/notifications/send.ts`), weil Mitglieder laut RLS nichts für andere anlegen dürfen. Schlägt eine Meldung fehl, wird nur protokolliert; die eigentliche Aktion gilt trotzdem.
- Training bestätigt, verschoben, abgesagt, Absage zurückgenommen, neue Mitteilung → alle außer dem, der es auslöst.
- Täglicher Lauf (`/api/cron/taeglich`, Vercel Cron 16:00 UTC = 17 Uhr Winterzeit, geschützt mit `CRON_SECRET`): neue empfohlene Termine → nur Coach und Admins (sie bestätigen; pro Tag nur einmal, gespeichert in `training_suggestions`); keine Zeiten für die Woche → das Mitglied selbst, einmal pro Woche (diese Woche bis Donnerstag, nächste ab Freitag, nur in der Trainingszeit); Veranstaltung morgen → alle, einmal.
- E-Mail gibt es nicht, weil Mitglieder sich mit Benutzernamen anmelden.

**Push einrichten.** Unter Einstellungen zeigt die App Admins, was in Vercel fehlt, mit frisch erzeugten Werten zum Kopieren (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`). Der öffentliche Schlüssel wird zur Laufzeit an die Seite gegeben, nicht beim Bauen eingesetzt. Am iPhone geht Push nur in der installierten App (ab iOS 16.4).

**Mitteilungen** (`/mitteilungen`): Coach und Admins schreiben, heften an und löschen; Mitglieder lesen.

**PWA.** `public/sw.js` zeigt ohne Netz eine Offline-Seite und empfängt Push. Daten werden absichtlich nicht zwischengespeichert, damit nie veraltete Termine angezeigt werden. Am Dashboard erklärt ein Hinweis das Installieren (iPhone: Teilen → Zum Home-Bildschirm; Android: Installieren-Knopf).

## 2026-12-20 · Phase 5: Saison und Veranstaltungen

**Keine Datenbankänderung nötig.** Tabellen `seasons` und `events`, die RLS-Regeln („nur Admins verwalten“) und `create_season(jahr)` gibt es seit Phase 1. Phase 5 baut die Oberfläche darauf.

**Feste Termine werden berechnet, bleiben aber änderbar.** Silvester-, Gemeinde- und Preisschnalzen legt `create_season` automatisch an. Admins können Datum, Uhrzeit (statt „ganztägig“), Ort und Notiz ändern, z. B. sobald die Uhrzeit des Preisschnalzens bekannt ist. Die Seite zeigt dann „Berechnet wäre …“. Löschen geht nur beim Gaudischnalzen, die festen Termine gehören zu jeder Saison.

**Gaudischnalzen** legt ein Admin unter Saison → „+ Gaudi“ an, beliebig viele pro Saison. Die Saison ergibt sich aus dem Datum (bis zum Preisschnalzen die laufende, danach die nächste); fehlt sie, wird sie mit angelegt.

**Neue Saison.** Admins legen die laufende und die nächste Saison per Knopf an. Die Vorschau der kommenden drei Saisonen rechnet direkt aus dem Ostertermin.

**Training am Veranstaltungstag.** Vorschläge gibt es an Veranstaltungstagen weiterhin keine (Phase 4). Ist an dem Tag schon ein Training bestätigt, warnt die App beim Speichern und auf der Veranstaltungsseite, sagt es aber nicht selbst ab. Das entscheidet Coach oder Admin.

## 2026-12-20 · Phase 4: Terminvorschläge

**Vorschläge werden live berechnet, nicht gespeichert.** Jeder Aufruf von „Trainings“ oder dem Dashboard rechnet die Vorschläge serverseitig frisch aus `availability`, Veranstaltungen und bestätigten Trainings (`lib/scheduling`, reine Funktion mit Tests). So sind sie nie veraltet und es braucht keine Datenbankänderung. Die Tabelle `training_suggestions` bleibt vorerst leer; sie wird erst gebraucht, wenn Phase 6 bei neuen Vorschlägen benachrichtigt.

**Coach-Wochenregel.** Gibt es in der Kalenderwoche einen noch kommenden Termin mit Coach (oder ein schon bestätigtes Training mit Coach), werden keine Termine ohne Coach vorgeschlagen. Vergangene Möglichkeiten zählen nicht, sie helfen niemandem mehr.

**Ein Vorschlag pro Zeitraum.** Startzeiten im 15-Minuten-Raster, deren Trainings sich überschneiden würden, werden zu einem Vorschlag zusammengefasst („möglich zwischen 18:00 und 21:00“). Empfohlen wird die Startzeit mit den meisten Schnalzern; beim Bestätigen kann man jede Startzeit des Zeitraums wählen.

**Gesperrte Tage.** An Tagen mit Veranstaltung gibt es keine Vorschläge (laut Anweisung), und an einem Tag mit bestätigtem Training keinen zweiten.

**Bewertung 0–100.** 60 Punkte für die Besetzung (9 von 10 = 30, alle = 60), 30 für den Coach, bis 10 für Spielraum (Zeitraum mindestens eine Stunde länger als das Training). Angezeigt als 5 Punkte plus „Sehr gut / Gut / Möglich“.

**Empfehlung 2–3 pro Woche, gleichmäßig verteilt.** Bis zur Mindestanzahl (2) wird immer der beste Termin gewählt, mit Abzug für Tage direkt neben einem schon gewählten Training. Ein dritter Termin wird nur empfohlen, wenn mindestens ein freier Tag dazwischen liegt. Bestätigte Trainings zählen mit. Alle übrigen Möglichkeiten bleiben unter „Weitere Möglichkeiten“ sichtbar.

**Bestätigen, ändern, absagen, abschließen** dürfen Coach und Admins (RLS-Regel aus Phase 1). Beim Bestätigen prüft der Server die Startzeit noch einmal gegen die aktuellen Verfügbarkeiten. „Mit Coach“ wird beim Bestätigen und Ändern aus der Verfügbarkeit gesetzt. Absagen braucht einen Grund und lässt sich zurücknehmen. Benachrichtigungen bei Änderung oder Absage kommen in Phase 6.

## 2026-12-19 · Phase 3: Verfügbarkeitskalender

**Konkrete Zeitfenster sind die einzige Wahrheit.** Die Terminfindung liest nur `availability`. Regelmäßige Zeiten (`availability_rules`) werden beim Speichern in konkrete Tage umgesetzt (`sync_availability_rule`, bis zum Saisonende), mit `source_rule_id` als Herkunft. Ein Tag, den jemand von Hand ändert, wird von Regeln nicht mehr überschrieben. Eine Regel löschen entfernt nur ihre künftigen Tage.

**Speichern in einem Schritt.** `replace_availability(profil, zeitraum, fenster)` ersetzt alles in einem Zeitraum atomar (Tag speichern, auf andere Tage übernehmen, Woche kopieren, Abwesenheit). Ragt ein altes Fenster hinaus (z. B. eine Urlaubswoche), bleibt der Rest stehen. Alle Funktionen laufen als `security invoker`, RLS gilt also weiter; zusätzlich prüfen sie „nur eigene Daten oder Admin“.

**Eingabe in halben Stunden.** Am Handy tippt man 30-Minuten-Kästchen an (Maus: ziehen). Das Raster läuft von `earliest_start` bis `latest_end` aus den Einstellungen. Feiner als 30 Minuten wäre am Daumen zu fummelig; die Berechnung arbeitet trotzdem mit echten Intervallen. Die Schnellauswahl („Ab 18 Uhr“, „Ganzer Tag“) endet immer bei `latest_end`. Die Pfeile zum Vortag und Folgetag speichern Geändertes automatisch, bevor sie den Tag wechseln.

**„Nicht verfügbar“ nur ganztägig.** Wer an einem Tag Zeiten einträgt, ist außerhalb davon automatisch nicht verfügbar. Ausdrücklich „nicht verfügbar“ gibt es pro Tag oder als Abwesenheit über mehrere Tage, damit man „sagt ab“ von „hat sich nicht gemeldet“ unterscheiden kann.

**Zuletzt aktualisiert.** `profiles.availability_updated_at` wird per Trigger bei jeder Änderung an Zeitfenstern oder Regeln gesetzt, auch beim Löschen.

**Gruppenkalender zeigt nur Möglichkeiten.** Er markiert Zeiträume, in denen genug Schnalzer die volle Trainingsdauer am Stück können, mit und ohne Coach (`lib/availability`, getestet). Die Wochenregel für den Coach, Bewertung und echte Vorschläge kommen in Phase 4.

**Admins tragen für andere ein** (`?fuer=<id>`), z. B. für Mitglieder ohne Smartphone.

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
