-- =====================================================================
-- Phase 3: Verfügbarkeitskalender
--
-- * profiles.availability_updated_at: wann jemand seine Verfügbarkeit
--   zuletzt geändert hat (auch beim Löschen), per Trigger gepflegt
-- * replace_availability(): ersetzt alle Zeitfenster eines Mitglieds in
--   einem Zeitraum in EINEM Schritt (Tag speichern, Woche kopieren,
--   Abwesenheit). Ragt ein bestehendes Fenster über den Zeitraum hinaus,
--   bleibt der Teil außerhalb erhalten.
-- * sync_availability_rule(): erzeugt aus einer wiederkehrenden Regel die
--   konkreten Zeitfenster. Tage, die jemand von Hand bearbeitet hat,
--   bleiben unberührt.
-- * delete_availability_rule(): löscht eine Regel samt ihren künftigen
--   Zeitfenstern.
--
-- Alle Funktionen laufen mit den Rechten des Aufrufers (security invoker),
-- die Row Level Security gilt also weiterhin.
-- =====================================================================

-- ---------------------------------------------------------------------
-- „Zuletzt aktualisiert“
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists availability_updated_at timestamptz;

comment on column public.profiles.availability_updated_at is
  'Letzte Änderung an Verfügbarkeit oder Regeln dieses Mitglieds (Trigger).';

update public.profiles p
set availability_updated_at = x.last
from (
  select profile_id, max(updated_at) as last from public.availability group by profile_id
) x
where x.profile_id = p.id and p.availability_updated_at is null;

create or replace function public.touch_availability_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile uuid := coalesce(new.profile_id, old.profile_id);
begin
  update public.profiles
  set availability_updated_at = now()
  where id = v_profile
    and availability_updated_at is distinct from now();
  return null;
end;
$$;

drop trigger if exists availability_touch_profile on public.availability;
create trigger availability_touch_profile
  after insert or update or delete on public.availability
  for each row execute function public.touch_availability_updated();

drop trigger if exists availability_rules_touch_profile on public.availability_rules;
create trigger availability_rules_touch_profile
  after insert or update or delete on public.availability_rules
  for each row execute function public.touch_availability_updated();

-- ---------------------------------------------------------------------
-- Zeitraum ersetzen
-- p_windows: [{"start": "...", "end": "...", "status": "available"}, ...]
-- ---------------------------------------------------------------------
create or replace function public.replace_availability(
  p_profile uuid,
  p_range   tstzrange,
  p_windows jsonb default '[]'::jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r record;
begin
  if p_range is null or isempty(p_range) or lower_inf(p_range) or upper_inf(p_range) then
    raise exception 'Ungültiger Zeitraum' using errcode = '22023';
  end if;
  if p_profile is distinct from (select auth.uid()) and not public.is_admin() then
    raise exception 'Nur die eigene Verfügbarkeit darf geändert werden.' using errcode = '42501';
  end if;

  for r in
    select id, period, status, source_rule_id
    from public.availability
    where profile_id = p_profile and period && p_range
    for update
  loop
    delete from public.availability where id = r.id;
    if lower(r.period) < lower(p_range) then
      insert into public.availability (profile_id, period, status, source_rule_id)
      values (p_profile, tstzrange(lower(r.period), lower(p_range), '[)'), r.status, r.source_rule_id);
    end if;
    if upper(r.period) > upper(p_range) then
      insert into public.availability (profile_id, period, status, source_rule_id)
      values (p_profile, tstzrange(upper(p_range), upper(r.period), '[)'), r.status, r.source_rule_id);
    end if;
  end loop;

  insert into public.availability (profile_id, period, status)
  select p_profile,
         tstzrange(greatest(w.s, lower(p_range)), least(w.e, upper(p_range)), '[)'),
         w.st
  from (
    select (x ->> 'start')::timestamptz as s,
           (x ->> 'end')::timestamptz   as e,
           coalesce(x ->> 'status', 'available')::public.availability_status as st
    from jsonb_array_elements(coalesce(p_windows, '[]'::jsonb)) as x
  ) w
  where least(w.e, upper(p_range)) > greatest(w.s, lower(p_range));
end;
$$;

-- ---------------------------------------------------------------------
-- Regel in konkrete Zeitfenster umsetzen (ab p_from bis p_until)
-- ---------------------------------------------------------------------
create or replace function public.sync_availability_rule(
  p_rule  uuid,
  p_from  date,
  p_until date
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rule    public.availability_rules;
  v_day     date;
  v_period  tstzrange;
  v_whole   tstzrange;
  v_count   integer := 0;
begin
  select * into v_rule from public.availability_rules where id = p_rule;
  if not found then
    return 0;
  end if;
  if v_rule.profile_id is distinct from (select auth.uid()) and not public.is_admin() then
    raise exception 'Nur die eigene Verfügbarkeit darf geändert werden.' using errcode = '42501';
  end if;

  -- Künftige Fenster dieser Regel neu aufbauen
  delete from public.availability
  where source_rule_id = p_rule
    and lower(period) >= (p_from::timestamp at time zone 'Europe/Vienna');

  for v_day in
    select g::date
    from generate_series(
      greatest(p_from, v_rule.valid_from),
      least(p_until, coalesce(v_rule.valid_until, p_until)),
      interval '1 day'
    ) as g
    where extract(isodow from g) = v_rule.weekday
  loop
    v_period := tstzrange((v_day + v_rule.start_time) at time zone 'Europe/Vienna',
                          (v_day + v_rule.end_time)   at time zone 'Europe/Vienna', '[)');
    v_whole  := tstzrange(v_day::timestamp at time zone 'Europe/Vienna',
                          (v_day + 1)::timestamp at time zone 'Europe/Vienna', '[)');
    -- Von Hand bearbeitete Tage (auch Abwesenheiten) und Überschneidungen auslassen
    if not exists (
      select 1 from public.availability a
      where a.profile_id = v_rule.profile_id
        and ((a.source_rule_id is null and a.period && v_whole) or a.period && v_period)
    ) then
      insert into public.availability (profile_id, period, status, source_rule_id)
      values (v_rule.profile_id, v_period, v_rule.status, v_rule.id);
      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- Regel löschen, vergangene Einträge bleiben als Historie stehen
-- ---------------------------------------------------------------------
create or replace function public.delete_availability_rule(p_rule uuid, p_from date)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_profile uuid;
begin
  select profile_id into v_profile from public.availability_rules where id = p_rule;
  if not found then
    return;
  end if;
  if v_profile is distinct from (select auth.uid()) and not public.is_admin() then
    raise exception 'Nur die eigene Verfügbarkeit darf geändert werden.' using errcode = '42501';
  end if;
  delete from public.availability
  where source_rule_id = p_rule
    and lower(period) >= (p_from::timestamp at time zone 'Europe/Vienna');
  delete from public.availability_rules where id = p_rule;
end;
$$;

revoke all on function public.replace_availability(uuid, tstzrange, jsonb) from public, anon;
revoke all on function public.sync_availability_rule(uuid, date, date) from public, anon;
revoke all on function public.delete_availability_rule(uuid, date) from public, anon;
revoke all on function public.touch_availability_updated() from public, anon, authenticated;
grant execute on function public.replace_availability(uuid, tstzrange, jsonb) to authenticated, service_role;
grant execute on function public.sync_availability_rule(uuid, date, date) to authenticated, service_role;
grant execute on function public.delete_availability_rule(uuid, date) to authenticated, service_role;
