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
