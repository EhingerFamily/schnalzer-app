-- =====================================================================
-- Tabellenrechte für die Data API
--
-- Neue Supabase-Projekte geben Tabellen im Schema public nicht mehr
-- automatisch für die Data API frei (Änderung 2026). Ohne diese Rechte
-- antwortet die Datenbank mit "permission denied" (42501), obwohl die
-- Row-Level-Security-Regeln passen. Die Rechte hier öffnen nur die Tür;
-- wer welche Zeilen sehen und ändern darf, regelt weiterhin RLS.
-- Besucher ohne Login (anon) bekommen weiterhin nichts.
-- Kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- Benachrichtigungen: Mitglieder dürfen nur „gelesen“ setzen
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Später angelegte Tabellen bekommen dieselben Rechte automatisch
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
