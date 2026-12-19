-- =====================================================================
-- Saisonkalender: Ostern, Fasching und Schnalztermine berechnen
--
-- Faschingssonntag  = Ostersonntag − 49 Tage
-- Preisschnalzen    = Sonntag vor dem Faschingssonntag (− 7 Tage)
-- Gemeindeschnalzen = eine Woche vor dem Preisschnalzen (− 14 Tage)
-- Silvesterschnalzen = 31.12. um 15:00 Uhr
-- Saison = 26.12. bis Preisschnalzen
--
-- Dieselbe Rechnung gibt es in TypeScript (lib/season) mit Tests.
-- =====================================================================

-- Ostersonntag nach dem gregorianischen Kalender (Algorithmus von Meeus/Jones/Butcher)
create function public.easter_sunday(p_year integer)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  a int := p_year % 19;
  b int := p_year / 100;
  c int := p_year % 100;
  d int := b / 4;
  e int := b % 4;
  f int := (b + 8) / 25;
  g int := (b - f + 1) / 3;
  h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4;
  k int := c % 4;
  l int := (32 + 2 * e + 2 * i - h - k) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
  mon int := (h + l - 7 * m + 114) / 31;
  dy int := ((h + l - 7 * m + 114) % 31) + 1;
begin
  return make_date(p_year, mon, dy);
end;
$$;

-- Ganzen Tag in Wiener Zeit als Zeitintervall
create function public.vienna_day(p_day date)
returns tstzrange
language sql
immutable
set search_path = ''
as $$
  select tstzrange(
    (p_day::timestamp) at time zone 'Europe/Vienna',
    ((p_day + 1)::timestamp) at time zone 'Europe/Vienna',
    '[)'
  );
$$;

-- Legt eine Saison samt automatisch berechneten Veranstaltungen an.
-- p_start_year = Jahr, in dem die Saison am 26.12. beginnt (z. B. 2026).
-- Mehrfaches Aufrufen ist ungefährlich (bestehende Einträge bleiben).
create function public.create_season(p_start_year integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_season_id   uuid;
  v_fasching    date := public.easter_sunday(p_start_year + 1) - 49;
  v_preis       date := v_fasching - 7;
  v_gemeinde    date := v_fasching - 14;
  v_silvester   timestamptz := (make_date(p_start_year, 12, 31) + time '15:00') at time zone 'Europe/Vienna';
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Nur Administratoren dürfen Saisonen anlegen.' using errcode = '42501';
  end if;

  insert into public.seasons (label, start_year, starts_on, ends_on)
  values (
    p_start_year || '/' || lpad(((p_start_year + 1) % 100)::text, 2, '0'),
    p_start_year,
    make_date(p_start_year, 12, 26),
    v_preis
  )
  on conflict (start_year) do update set ends_on = excluded.ends_on
  returning id into v_season_id;

  insert into public.events (season_id, type, title, period, all_day, auto_generated)
  values
    (v_season_id, 'silvester', 'Silvesterschnalzen',
       tstzrange(v_silvester, v_silvester + interval '1 hour', '[)'), false, true),
    (v_season_id, 'gemeinde', 'Gemeindeschnalzen', public.vienna_day(v_gemeinde), true, true),
    (v_season_id, 'preis', 'Preisschnalzen', public.vienna_day(v_preis), true, true)
  on conflict (season_id, type) where auto_generated and type in ('silvester', 'gemeinde', 'preis')
  do nothing;

  return v_season_id;
end;
$$;

revoke execute on function public.create_season(integer) from public, anon;
grant execute on function public.create_season(integer) to authenticated, service_role;
