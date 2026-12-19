# Terminfindung (Phase 4)

Hier entsteht die reine TypeScript-Funktion, die aus allen Verfügbarkeiten Trainingsvorschläge berechnet. Regeln laut Programmieranweisung:

- 90 Minuten (aus `group_settings.training_duration_min`), durchgehend verfügbar
- mindestens 9 Schnalzer (`group_settings.min_schnalzer`)
- Kalenderwoche Montag bis Sonntag
- gibt es in der Woche mindestens einen Termin mit Coach, fallen alle Termine ohne Coach weg
- Startzeiten im 15-Minuten-Raster, nur zwischen `earliest_start` und `latest_end`
- keine Vorschläge an Veranstaltungstagen und keine Überschneidung mit bestätigten Trainings
- Bewertung nach Anzahl Schnalzer und gleichmäßiger Verteilung über die Woche

Die Testdaten in `supabase/seed.sql` enthalten bereits passende Sonderfälle.
