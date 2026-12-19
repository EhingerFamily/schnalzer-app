#!/usr/bin/env bash
# Erzeugt supabase/setup.sql aus allen Migrationen und den Testdaten.
# Diese eine Datei kann man im Supabase SQL Editor einfügen und ausführen.
set -euo pipefail
cd "$(dirname "$0")/.."
out=supabase/setup.sql
{
  echo "-- ====================================================================="
  echo "-- Schnalzer-App: komplette Ersteinrichtung der Datenbank"
  echo "-- AUTOMATISCH ERZEUGT mit scripts/build-setup-sql.sh – nicht von Hand ändern."
  echo "--"
  echo "-- So geht's: Supabase → SQL Editor → New query → gesamten Inhalt dieser"
  echo "-- Datei einfügen → Run. Nur EINMAL in einem neuen, leeren Projekt ausführen."
  echo "-- ====================================================================="
  echo
  echo "begin;"
  for f in supabase/migrations/*.sql; do
    echo
    echo "-- >>> $(basename "$f")"
    cat "$f"
  done
  echo
  echo "-- >>> seed.sql (Testdaten)"
  cat supabase/seed.sql
  echo
  echo "commit;"
} > "$out"
echo "geschrieben: $out"
