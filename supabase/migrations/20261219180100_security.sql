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
