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
