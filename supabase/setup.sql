-- =====================================================================
-- Schnalzer-App: komplette Ersteinrichtung der Datenbank
-- AUTOMATISCH ERZEUGT mit scripts/build-setup-sql.sh – nicht von Hand ändern.
--
-- So geht's: Supabase → SQL Editor → New query → gesamten Inhalt dieser
-- Datei einfügen → Run. Nur EINMAL in einem neuen, leeren Projekt ausführen.
-- =====================================================================

begin;

-- >>> 20261219180000_schema.sql
-- =====================================================================
-- Schnalzer-App Pass Anthering IV – Datenbankschema (Phase 1)
--
-- Alle Zeitpunkte werden als timestamptz bzw. tstzrange gespeichert
-- (intern UTC). Angezeigt wird in der App immer Europe/Vienna.
-- Zeitintervalle sind halboffen: [Beginn, Ende).
-- =====================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Aufzählungstypen
-- ---------------------------------------------------------------------
create type public.member_type as enum ('schnalzer', 'coach');
create type public.availability_status as enum ('available', 'unavailable');
create type public.event_type as enum ('silvester', 'gemeinde', 'preis', 'gaudi');
create type public.suggestion_status as enum ('open', 'confirmed', 'dismissed', 'outdated');
create type public.training_status as enum ('confirmed', 'cancelled', 'completed');
create type public.notification_type as enum (
  'suggestion_new',
  'training_confirmed',
  'training_changed',
  'training_cancelled',
  'availability_missing',
  'event_upcoming',
  'announcement'
);

-- ---------------------------------------------------------------------
-- Hilfsfunktion: updated_at automatisch setzen
-- ---------------------------------------------------------------------
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 1. profiles – ein Eintrag pro Mitglied, verknüpft mit dem Login
-- ---------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (length(trim(display_name)) between 1 and 80),
  email         text,
  member_type   public.member_type not null default 'schnalzer',
  is_admin      boolean not null default false,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.profiles is 'Mitglieder der Pass (Schnalzer und Coach). is_admin ist unabhängig vom Typ.';

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. group_settings – genau eine Zeile mit den Gruppeneinstellungen
-- ---------------------------------------------------------------------
create table public.group_settings (
  id                      smallint primary key default 1 check (id = 1),
  group_name              text not null default 'Pass Anthering IV',
  training_location       text,
  training_duration_min   integer not null default 90  check (training_duration_min between 30 and 240),
  min_schnalzer           integer not null default 9   check (min_schnalzer between 1 and 20),
  trainings_per_week_min  integer not null default 2   check (trainings_per_week_min between 0 and 7),
  trainings_per_week_max  integer not null default 3   check (trainings_per_week_max between 1 and 7),
  earliest_start          time    not null default '08:00',
  latest_end              time    not null default '22:00',
  slot_step_min           integer not null default 15  check (slot_step_min in (5, 10, 15, 30, 60)),
  timezone                text    not null default 'Europe/Vienna',
  updated_at              timestamptz not null default now(),
  check (trainings_per_week_max >= trainings_per_week_min),
  check (latest_end > earliest_start)
);
comment on table public.group_settings is 'Einstellungen der Pass. Es gibt immer genau eine Zeile (id = 1).';

create trigger group_settings_updated_at before update on public.group_settings
  for each row execute function public.set_updated_at();

insert into public.group_settings (id) values (1);

-- ---------------------------------------------------------------------
-- 3. availability_rules – wiederkehrende Verfügbarkeit
--    weekday nach ISO: 1 = Montag … 7 = Sonntag
-- ---------------------------------------------------------------------
create table public.availability_rules (
  id           uuid primary key default gen_random_uuid(),
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  weekday      smallint not null check (weekday between 1 and 7),
  start_time   time not null,
  end_time     time not null,
  status       public.availability_status not null default 'available',
  valid_from   date not null default current_date,
  valid_until  date,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_time > start_time),
  check (valid_until is null or valid_until >= valid_from)
);
create index availability_rules_profile_idx on public.availability_rules (profile_id);

create trigger availability_rules_updated_at before update on public.availability_rules
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. availability – konkrete Zeitfenster eines Mitglieds
--    Nicht eingetragene Zeit hat KEINEN Datensatz = nicht verfügbar.
-- ---------------------------------------------------------------------
create table public.availability (
  id              uuid primary key default gen_random_uuid(),
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  period          tstzrange not null,
  status          public.availability_status not null default 'available',
  source_rule_id  uuid references public.availability_rules (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (not isempty(period)),
  check (lower_inc(period) and not upper_inc(period)),
  check (not lower_inf(period) and not upper_inf(period)),
  -- Ein Mitglied kann keine zwei überlappenden Zeitfenster haben
  constraint availability_no_overlap
    exclude using gist (profile_id with =, period with &&)
);
create index availability_period_idx on public.availability using gist (period);

create trigger availability_updated_at before update on public.availability
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. seasons – eine Saison pro Jahr (26.12. bis Preisschnalzen)
-- ---------------------------------------------------------------------
create table public.seasons (
  id          uuid primary key default gen_random_uuid(),
  label       text not null unique,          -- z. B. '2026/27'
  start_year  integer not null unique,       -- z. B. 2026
  starts_on   date not null,
  ends_on     date not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on > starts_on)
);

create trigger seasons_updated_at before update on public.seasons
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 6. events – Veranstaltungen der Saison
-- ---------------------------------------------------------------------
create table public.events (
  id              uuid primary key default gen_random_uuid(),
  season_id       uuid not null references public.seasons (id) on delete cascade,
  type            public.event_type not null,
  title           text not null,
  period          tstzrange not null,
  all_day         boolean not null default false,
  location        text,
  notes           text,
  auto_generated  boolean not null default false,
  created_by      uuid references public.profiles (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (not isempty(period)),
  check (not lower_inf(period) and not upper_inf(period))
);
create index events_season_idx on public.events (season_id);
create index events_period_idx on public.events using gist (period);
-- Pro Saison höchstens ein automatisch erzeugtes Silvester-, Gemeinde- und Preisschnalzen
create unique index events_auto_unique on public.events (season_id, type)
  where auto_generated and type in ('silvester', 'gemeinde', 'preis');

create trigger events_updated_at before update on public.events
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 7. training_suggestions – berechnete Vorschläge (schreibt nur der Server)
-- ---------------------------------------------------------------------
create table public.training_suggestions (
  id                    uuid primary key default gen_random_uuid(),
  season_id             uuid references public.seasons (id) on delete cascade,
  week_start            date not null check (extract(isodow from week_start) = 1),
  period                tstzrange not null,
  schnalzer_count       integer not null check (schnalzer_count >= 0),
  coach_available       boolean not null,
  score                 numeric(8, 3) not null default 0,
  available_member_ids  uuid[] not null default '{}',
  status                public.suggestion_status not null default 'open',
  created_at            timestamptz not null default now(),
  check (not isempty(period))
);
create index training_suggestions_week_idx on public.training_suggestions (week_start);
-- Keine doppelten offenen Vorschläge für dasselbe Zeitfenster
create unique index training_suggestions_open_unique on public.training_suggestions (period)
  where status = 'open';

-- ---------------------------------------------------------------------
-- 8. trainings – bestätigte Trainings
-- ---------------------------------------------------------------------
create table public.trainings (
  id             uuid primary key default gen_random_uuid(),
  season_id      uuid references public.seasons (id) on delete set null,
  suggestion_id  uuid references public.training_suggestions (id) on delete set null,
  period         tstzrange not null,
  location       text,
  status         public.training_status not null default 'confirmed',
  with_coach     boolean not null default true,
  confirmed_by   uuid references public.profiles (id) on delete set null,
  confirmed_at   timestamptz not null default now(),
  cancel_reason  text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (not isempty(period)),
  check (not lower_inf(period) and not upper_inf(period)),
  check (status <> 'cancelled' or cancel_reason is not null),
  -- Zwei nicht abgesagte Trainings dürfen sich nicht überschneiden
  constraint trainings_no_overlap
    exclude using gist (period with &&) where (status <> 'cancelled')
);
create index trainings_season_idx on public.trainings (season_id);

create trigger trainings_updated_at before update on public.trainings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 9. training_attendance – tatsächliche Anwesenheit
-- ---------------------------------------------------------------------
create table public.training_attendance (
  training_id  uuid not null references public.trainings (id) on delete cascade,
  profile_id   uuid not null references public.profiles (id) on delete cascade,
  present      boolean not null,
  recorded_by  uuid references public.profiles (id) on delete set null,
  recorded_at  timestamptz not null default now(),
  primary key (training_id, profile_id)
);
create index training_attendance_profile_idx on public.training_attendance (profile_id);

-- ---------------------------------------------------------------------
-- 10. announcements – Gruppenmitteilungen
-- ---------------------------------------------------------------------
create table public.announcements (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid references public.profiles (id) on delete set null,
  title       text not null check (length(trim(title)) between 1 and 120),
  body        text not null default '',
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create trigger announcements_updated_at before update on public.announcements
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 11. notifications – Benachrichtigungen pro Mitglied (schreibt der Server)
-- ---------------------------------------------------------------------
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  type        public.notification_type not null,
  title       text not null,
  body        text,
  payload     jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_profile_idx on public.notifications (profile_id, created_at desc);

-- ---------------------------------------------------------------------
-- 12. push_subscriptions – Push-Freigaben pro Gerät
-- ---------------------------------------------------------------------
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  created_at  timestamptz not null default now()
);
create index push_subscriptions_profile_idx on public.push_subscriptions (profile_id);

-- ---------------------------------------------------------------------
-- Neues Login → Profil automatisch anlegen
-- (Admin lädt per E-Mail ein; Name und Typ kommen aus den Einladungsdaten)
-- ---------------------------------------------------------------------
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, member_type)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)),
    case when new.raw_user_meta_data ->> 'member_type' = 'coach'
         then 'coach'::public.member_type
         else 'schnalzer'::public.member_type end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- >>> 20261219180100_security.sql
-- =====================================================================
-- Rollen und Berechtigungen (Row Level Security)
--
-- Grundsatz: Nicht eingeloggte Besucher sehen nichts. Eingeloggte,
-- aktive Mitglieder sehen die Gruppendaten. Schreiben dürfen sie nur,
-- was ihre Rolle erlaubt. Vorschläge und Benachrichtigungen schreibt
-- ausschließlich der Server (mit dem Secret Key, der RLS umgeht).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Hilfsfunktionen für die Regeln
-- security definer, damit sie profiles lesen können, ohne selbst an
-- RLS zu scheitern.
-- ---------------------------------------------------------------------
create function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and is_admin
  );
$$;

create function public.is_coach_or_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and (is_admin or member_type = 'coach')
  );
$$;

revoke execute on function public.is_member(), public.is_admin(), public.is_coach_or_admin() from public, anon;
grant execute on function public.is_member(), public.is_admin(), public.is_coach_or_admin() to authenticated, service_role;

-- Mitglieder dürfen ihr eigenes Profil bearbeiten (z. B. Anzeigename),
-- aber Rolle, Admin-Recht und Aktiv-Status nur ein Admin ändern.
create function public.protect_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- auth.uid() ist leer bei Server-/SQL-Editor-Zugriff: dort ist alles erlaubt
  if (select auth.uid()) is not null and not public.is_admin() then
    if new.is_admin    is distinct from old.is_admin
    or new.member_type is distinct from old.member_type
    or new.active      is distinct from old.active
    or new.email       is distinct from old.email then
      raise exception 'Nur Administratoren dürfen Rolle, Admin-Recht, Status oder E-Mail ändern.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- Es muss immer mindestens ein aktiver Admin übrig bleiben
create function public.keep_one_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.is_admin and old.active)
     and (tg_op = 'DELETE' or not (new.is_admin and new.active))
     and not exists (
       select 1 from public.profiles
       where id <> old.id and is_admin and active
     ) then
    raise exception 'Es muss mindestens ein aktiver Administrator bleiben.'
      using errcode = '23514';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger profiles_keep_one_admin before update or delete on public.profiles
  for each row execute function public.keep_one_admin();

-- ---------------------------------------------------------------------
-- RLS einschalten (ohne passende Regel ist dann alles verboten)
-- ---------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.group_settings        enable row level security;
alter table public.availability_rules    enable row level security;
alter table public.availability          enable row level security;
alter table public.seasons               enable row level security;
alter table public.events                enable row level security;
alter table public.training_suggestions  enable row level security;
alter table public.trainings             enable row level security;
alter table public.training_attendance   enable row level security;
alter table public.announcements         enable row level security;
alter table public.notifications         enable row level security;
alter table public.push_subscriptions    enable row level security;

-- Besucher ohne Login bekommen gar keinen Tabellenzugriff
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------
create policy "Mitglieder sehen alle Mitglieder" on public.profiles
  for select to authenticated
  using (public.is_member() or id = (select auth.uid()));

create policy "Eigenes Profil oder Admin bearbeitet" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()) or public.is_admin())
  with check (id = (select auth.uid()) or public.is_admin());

create policy "Admin legt Profile an" on public.profiles
  for insert to authenticated
  with check (public.is_admin());

create policy "Admin löscht Profile" on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------
-- group_settings
-- ---------------------------------------------------------------------
create policy "Mitglieder lesen Einstellungen" on public.group_settings
  for select to authenticated using (public.is_member());

create policy "Admin ändert Einstellungen" on public.group_settings
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- availability_rules und availability
-- Jeder sieht die Gruppe, ändert aber nur die eigenen Einträge.
-- Admins dürfen auch für andere eintragen.
-- ---------------------------------------------------------------------
create policy "Mitglieder sehen Regeln" on public.availability_rules
  for select to authenticated using (public.is_member());

create policy "Eigene Regeln anlegen" on public.availability_rules
  for insert to authenticated
  with check (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

create policy "Eigene Regeln ändern" on public.availability_rules
  for update to authenticated
  using (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()))
  with check (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

create policy "Eigene Regeln löschen" on public.availability_rules
  for delete to authenticated
  using (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

create policy "Mitglieder sehen Verfügbarkeiten" on public.availability
  for select to authenticated using (public.is_member());

create policy "Eigene Verfügbarkeit anlegen" on public.availability
  for insert to authenticated
  with check (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

create policy "Eigene Verfügbarkeit ändern" on public.availability
  for update to authenticated
  using (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()))
  with check (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

create policy "Eigene Verfügbarkeit löschen" on public.availability
  for delete to authenticated
  using (public.is_member() and (profile_id = (select auth.uid()) or public.is_admin()));

-- ---------------------------------------------------------------------
-- seasons und events – lesen alle, verwalten nur Admins
-- ---------------------------------------------------------------------
create policy "Mitglieder sehen Saisonen" on public.seasons
  for select to authenticated using (public.is_member());

create policy "Admin verwaltet Saisonen" on public.seasons
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "Mitglieder sehen Veranstaltungen" on public.events
  for select to authenticated using (public.is_member());

create policy "Admin verwaltet Veranstaltungen" on public.events
  for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- training_suggestions – nur lesen; schreiben tut der Server
-- ---------------------------------------------------------------------
create policy "Mitglieder sehen Vorschläge" on public.training_suggestions
  for select to authenticated using (public.is_member());

-- ---------------------------------------------------------------------
-- trainings und training_attendance – lesen alle, verwalten Coach/Admin
-- ---------------------------------------------------------------------
create policy "Mitglieder sehen Trainings" on public.trainings
  for select to authenticated using (public.is_member());

create policy "Coach oder Admin verwaltet Trainings" on public.trainings
  for all to authenticated
  using (public.is_coach_or_admin()) with check (public.is_coach_or_admin());

create policy "Mitglieder sehen Anwesenheit" on public.training_attendance
  for select to authenticated using (public.is_member());

create policy "Coach oder Admin trägt Anwesenheit ein" on public.training_attendance
  for all to authenticated
  using (public.is_coach_or_admin()) with check (public.is_coach_or_admin());

-- ---------------------------------------------------------------------
-- announcements – lesen alle, schreiben Coach/Admin
-- ---------------------------------------------------------------------
create policy "Mitglieder lesen Mitteilungen" on public.announcements
  for select to authenticated using (public.is_member());

create policy "Coach oder Admin schreibt Mitteilungen" on public.announcements
  for insert to authenticated
  with check (public.is_coach_or_admin() and author_id = (select auth.uid()));

create policy "Verfasser oder Admin ändert Mitteilungen" on public.announcements
  for update to authenticated
  using (public.is_coach_or_admin() and (author_id = (select auth.uid()) or public.is_admin()))
  with check (public.is_coach_or_admin() and (author_id = (select auth.uid()) or public.is_admin()));

create policy "Verfasser oder Admin löscht Mitteilungen" on public.announcements
  for delete to authenticated
  using (public.is_coach_or_admin() and (author_id = (select auth.uid()) or public.is_admin()));

-- ---------------------------------------------------------------------
-- notifications – jeder sieht nur die eigenen, darf sie als gelesen
-- markieren oder löschen; anlegen tut der Server
-- ---------------------------------------------------------------------
create policy "Eigene Benachrichtigungen lesen" on public.notifications
  for select to authenticated using (profile_id = (select auth.uid()));

create policy "Eigene Benachrichtigungen als gelesen markieren" on public.notifications
  for update to authenticated
  using (profile_id = (select auth.uid())) with check (profile_id = (select auth.uid()));

create policy "Eigene Benachrichtigungen löschen" on public.notifications
  for delete to authenticated using (profile_id = (select auth.uid()));

-- Nur read_at darf vom Mitglied geändert werden
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------
-- push_subscriptions – nur die eigenen Geräte
-- ---------------------------------------------------------------------
create policy "Eigene Push-Freigaben" on public.push_subscriptions
  for all to authenticated
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()) and public.is_member());

-- >>> 20261219180200_season_functions.sql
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

-- >>> 20261219200000_api_grants.sql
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

-- >>> 20261220090000_availability.sql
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

-- >>> 20261226170000_training_reminder.sql
-- =====================================================================
-- Erinnerung 30 Minuten vor jedem Training
--
-- Supabase sieht jede Minute nach, ob ein Training ansteht, und ruft nur
-- dann die App auf (/api/cron/erinnerung). Die App verschickt die
-- Benachrichtigungen. Vercel selbst kann im Gratis-Tarif nur einmal am Tag
-- etwas starten, deshalb kommt der Anstoß von hier.
-- Kann gefahrlos mehrfach ausgeführt werden.
-- =====================================================================

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

alter type public.notification_type add value if not exists 'training_reminder';

-- Für welchen Beginn wurde schon erinnert? Wird das Training verschoben,
-- passt der Wert nicht mehr und es gibt für die neue Zeit eine Erinnerung.
alter table public.trainings add column if not exists reminded_for timestamptz;

-- Fällige Trainings holen und im selben Schritt als erinnert markieren.
-- So geht auch bei zwei gleichzeitigen Aufrufen nichts doppelt hinaus.
create or replace function public.claim_training_reminders()
returns table (id uuid, starts_at timestamptz, ends_at timestamptz, location text, with_coach boolean)
language sql
security invoker
set search_path = ''
as $$
  update public.trainings t
     set reminded_for = lower(t.period)
   where t.status = 'confirmed'
     and lower(t.period) > now()
     and lower(t.period) <= now() + interval '30 minutes'
     and t.reminded_for is distinct from lower(t.period)
  returning t.id, lower(t.period), upper(t.period), t.location, t.with_coach;
$$;

-- Nur der Server (Secret Key) darf das aufrufen
revoke all on function public.claim_training_reminders() from public, anon, authenticated;
grant execute on function public.claim_training_reminders() to service_role;

-- Jede Minute nachsehen
select cron.schedule(
  'training-erinnerung',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://schnalzer-app.vercel.app/api/cron/erinnerung',
    timeout_milliseconds := 20000
  )
  where exists (
    select 1 from public.trainings t
     where t.status = 'confirmed'
       and lower(t.period) > now()
       and lower(t.period) <= now() + interval '30 minutes'
       and t.reminded_for is distinct from lower(t.period)
  );
  $$
);

-- Protokoll des Zeitplans klein halten: täglich alles löschen, was älter als 7 Tage ist
select cron.schedule(
  'cron-protokoll-aufraeumen',
  '30 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$
);

-- >>> seed.sql (Testdaten)
-- =====================================================================
-- Testdaten: 10 Schnalzer + 1 Coach, Saison 2026/27, Verfügbarkeiten
--
-- NUR ZUM AUSPROBIEREN. Die Testmitglieder haben kein Passwort und
-- können sich nicht einloggen. Sie dienen dazu, Kalender und
-- Terminfindung mit realistischen Daten zu sehen.
-- Die E-Mail-Adressen enden auf @example.com (reservierte Testdomain).
--
-- Eingebaute Testfälle:
--   * Mo/Mi: alle 10 Schnalzer + Coach  → Termine MIT Coach
--   * Di/Do: genau 9 Schnalzer, kein Coach
--   * KW 1/2027 (04.–10.01.): Coach im Urlaub → Woche ohne Coach-Termin,
--     hier greift die Ausnahme "Training ohne Coach"
--   * Markus kann mittwochs erst ab 19:00 → nur 19:00–20:30 passt für alle
-- =====================================================================

-- ---------------------------------------------------------------------
-- Mitglieder (der Trigger legt die Profile automatisch an)
-- ---------------------------------------------------------------------
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  '00000000-0000-0000-0000-000000000000',
  m.id::uuid,
  'authenticated',
  'authenticated',
  m.email,
  '',            -- kein Passwort: Login nicht möglich
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('display_name', m.name, 'member_type', m.kind),
  now(), now(),
  '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001', 'florian.huber@example.com',          'Florian Huber',          'schnalzer'),
  ('00000000-0000-4000-a000-000000000002', 'matthias.gruber@example.com',        'Matthias Gruber',        'schnalzer'),
  ('00000000-0000-4000-a000-000000000003', 'stefan.wimmer@example.com',          'Stefan Wimmer',          'schnalzer'),
  ('00000000-0000-4000-a000-000000000004', 'thomas.eder@example.com',            'Thomas Eder',            'schnalzer'),
  ('00000000-0000-4000-a000-000000000005', 'markus.haslauer@example.com',        'Markus Haslauer',        'schnalzer'),
  ('00000000-0000-4000-a000-000000000006', 'christoph.brandstaetter@example.com','Christoph Brandstätter', 'schnalzer'),
  ('00000000-0000-4000-a000-000000000007', 'lukas.moser@example.com',            'Lukas Moser',            'schnalzer'),
  ('00000000-0000-4000-a000-000000000008', 'andreas.lindner@example.com',        'Andreas Lindner',        'schnalzer'),
  ('00000000-0000-4000-a000-000000000009', 'martin.schwaiger@example.com',       'Martin Schwaiger',       'schnalzer'),
  ('00000000-0000-4000-a000-000000000010', 'johannes.reiter@example.com',        'Johannes Reiter',        'schnalzer'),
  ('00000000-0000-4000-a000-000000000011', 'georg.aigner@example.com',           'Georg Aigner',           'coach')
) as m(id, email, name, kind)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Gruppeneinstellungen
-- ---------------------------------------------------------------------
update public.group_settings
set training_location = 'Trainingsplatz Anthering (Testwert, bitte in den Einstellungen ändern)'
where id = 1;

-- ---------------------------------------------------------------------
-- Saison 2026/27 mit Silvester-, Gemeinde- (24.01.2027) und
-- Preisschnalzen (31.01.2027)
-- ---------------------------------------------------------------------
select public.create_season(2026);

insert into public.events (season_id, type, title, period, location, notes)
select s.id, 'gaudi', 'Gaudischnalzen',
       tstzrange(timestamp '2027-01-16 14:00' at time zone 'Europe/Vienna',
                 timestamp '2027-01-16 17:00' at time zone 'Europe/Vienna', '[)'),
       'Anthering', 'Testtermin, wird individuell vereinbart'
from public.seasons s
where s.start_year = 2026
  and not exists (select 1 from public.events e where e.season_id = s.id and e.type = 'gaudi');

-- ---------------------------------------------------------------------
-- Wiederkehrende Verfügbarkeit (Wochentag nach ISO: 1 = Montag)
-- ---------------------------------------------------------------------
with rules(member_no, weekday, start_time, end_time) as (
  values
  -- Florian
  (1, 1, '18:00', '21:30'), (1, 2, '18:00', '21:30'), (1, 3, '18:00', '21:30'), (1, 4, '18:00', '21:30'), (1, 6, '10:00', '13:00'),
  -- Matthias
  (2, 1, '18:00', '21:30'), (2, 2, '18:00', '21:30'), (2, 3, '18:00', '21:30'), (2, 4, '18:00', '21:30'), (2, 6, '10:00', '13:00'),
  -- Stefan: dienstags nie
  (3, 1, '18:00', '21:30'),                           (3, 3, '18:00', '21:30'), (3, 4, '18:00', '21:30'),
  -- Thomas
  (4, 1, '18:00', '21:30'), (4, 2, '18:00', '21:30'), (4, 3, '18:00', '21:30'), (4, 4, '18:00', '21:30'), (4, 6, '10:00', '13:00'),
  -- Markus: mittwochs erst ab 19:00
  (5, 1, '18:00', '21:30'), (5, 2, '18:00', '21:30'), (5, 3, '19:00', '21:30'), (5, 4, '18:00', '21:30'),
  -- Christoph
  (6, 1, '18:00', '21:30'), (6, 2, '18:00', '21:30'), (6, 3, '18:00', '21:30'), (6, 4, '18:00', '21:30'), (6, 6, '10:00', '13:00'),
  -- Lukas: donnerstags nie, dafür freitags
  (7, 1, '18:00', '21:30'), (7, 2, '18:00', '21:30'), (7, 3, '18:00', '21:30'),                           (7, 5, '18:00', '21:00'),
  -- Andreas
  (8, 1, '18:00', '21:30'), (8, 2, '18:00', '21:30'), (8, 3, '18:00', '21:30'), (8, 4, '18:00', '21:30'), (8, 6, '10:00', '13:00'),
  -- Martin: montags erst ab 18:30
  (9, 1, '18:30', '21:30'), (9, 2, '18:00', '21:30'), (9, 3, '18:00', '21:30'), (9, 4, '18:00', '21:30'),
  -- Johannes
  (10, 1, '18:00', '21:30'), (10, 2, '18:00', '21:30'), (10, 3, '18:00', '21:30'), (10, 4, '18:00', '21:30'), (10, 6, '10:00', '13:00'),
  -- Georg (Coach): Mo, Mi, Fr
  (11, 1, '18:00', '21:00'), (11, 3, '18:30', '21:30'), (11, 5, '17:00', '20:00')
)
insert into public.availability_rules (profile_id, weekday, start_time, end_time, status, valid_from, valid_until)
select ('00000000-0000-4000-a000-0000000000' || lpad(r.member_no::text, 2, '0'))::uuid,
       r.weekday, r.start_time::time, r.end_time::time, 'available',
       date '2026-12-26', date '2027-01-31'
from rules r
where not exists (select 1 from public.availability_rules);

-- ---------------------------------------------------------------------
-- Konkrete Zeitfenster aus den Regeln erzeugen (26.12.2026–31.01.2027)
-- ---------------------------------------------------------------------
insert into public.availability (profile_id, period, status, source_rule_id)
select r.profile_id,
       tstzrange((d::date + r.start_time) at time zone 'Europe/Vienna',
                 (d::date + r.end_time)   at time zone 'Europe/Vienna', '[)'),
       r.status,
       r.id
from public.availability_rules r
cross join generate_series(r.valid_from, r.valid_until, interval '1 day') as d
where extract(isodow from d) = r.weekday
  and not exists (select 1 from public.availability a where a.source_rule_id = r.id);

-- ---------------------------------------------------------------------
-- Ausnahme: Coach vom 04.01. bis 10.01.2027 im Urlaub
-- ---------------------------------------------------------------------
delete from public.availability
where profile_id = '00000000-0000-4000-a000-000000000011'
  and period && tstzrange(timestamp '2027-01-04 00:00' at time zone 'Europe/Vienna',
                          timestamp '2027-01-11 00:00' at time zone 'Europe/Vienna', '[)');

insert into public.availability (profile_id, period, status)
values ('00000000-0000-4000-a000-000000000011',
        tstzrange(timestamp '2027-01-04 00:00' at time zone 'Europe/Vienna',
                  timestamp '2027-01-11 00:00' at time zone 'Europe/Vienna', '[)'),
        'unavailable');

-- ---------------------------------------------------------------------
-- Eine Gruppenmitteilung vom Coach
-- ---------------------------------------------------------------------
insert into public.announcements (author_id, title, body, pinned)
select '00000000-0000-4000-a000-000000000011',
       'Willkommen zur Saison 2026/27',
       'Bitte tragt eure Verfügbarkeit bis Weihnachten ein. Erstes Training nach dem Stefanitag.',
       true
where not exists (select 1 from public.announcements);

commit;
