# Terminfindung (Phase 4)

`index.ts` berechnet aus allen Verfügbarkeiten die Trainingsvorschläge einer Kalenderwoche (`planWeek`). Rein, ohne Datenbank, getestet in `scheduling.test.ts`. `queries.ts` lädt die Daten aus Supabase und ruft `planWeek` auf.

Regeln und Begründungen: siehe `docs/decisions.md`, Abschnitt „Phase 4“.
