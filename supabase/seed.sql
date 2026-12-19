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
