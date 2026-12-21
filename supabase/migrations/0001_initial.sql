create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'Europe/Berlin',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null default 'manual',
  source_activity_id text,
  activity_type text not null,
  started_at timestamptz not null,
  duration_seconds integer check(duration_seconds is null or duration_seconds >= 0),
  distance_m integer check(distance_m is null or distance_m >= 0),
  elevation_gain_m numeric,
  avg_hr integer,
  max_hr integer,
  avg_pace_seconds_per_km integer,
  calories integer,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(user_id,source,source_activity_id)
);
create table if not exists public.wellness_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  measured_at timestamptz not null,
  metric_type text not null,
  value numeric not null,
  unit text,
  source text not null,
  raw_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.shift_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  external_id text,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  event_type text,
  raw_data jsonb not null default '{}'::jsonb,
  check(ends_at > starts_at),
  unique(user_id,external_id)
);
create table if not exists public.training_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  note_date date not null default current_date,
  category text not null default 'general',
  body text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.coach_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  analysis_type text not null default 'weekly',
  summary text not null,
  details jsonb not null default '{}'::jsonb,
  model text,
  created_at timestamptz not null default now(),
  check(period_end >= period_start)
);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','activities','wellness_metrics','shift_events','training_notes','coach_analyses'] LOOP
    EXECUTE format('alter table public.%I enable row level security',t);
  END LOOP;
END $$;

create policy "profile owner access" on public.profiles for all to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);
create policy "activities owner access" on public.activities for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "wellness owner access" on public.wellness_metrics for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "shifts owner access" on public.shift_events for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "notes owner access" on public.training_notes for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy "analyses owner access" on public.coach_analyses for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

grant select,insert,update,delete on public.profiles,public.activities,public.wellness_metrics,public.shift_events,public.training_notes,public.coach_analyses to authenticated;
create index if not exists activities_user_started_idx on public.activities(user_id,started_at desc);
create index if not exists wellness_user_measured_idx on public.wellness_metrics(user_id,measured_at desc);
create index if not exists shifts_user_start_idx on public.shift_events(user_id,starts_at);
create index if not exists notes_user_date_idx on public.training_notes(user_id,note_date desc);
create index if not exists analyses_user_period_idx on public.coach_analyses(user_id,period_start desc);
