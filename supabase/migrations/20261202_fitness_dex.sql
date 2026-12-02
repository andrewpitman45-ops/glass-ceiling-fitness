begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.fitness_dex_creatures (
  id integer primary key check (id between 1 and 20),
  number integer not null unique check (number between 1 and 20),
  name text not null unique,
  element_type text not null check (element_type in ('Flame', 'Tide', 'Grove', 'Spark', 'Stone', 'Gale')),
  rarity text not null check (rarity in ('Common', 'Uncommon', 'Rare', 'Epic', 'Legendary')),
  description text not null,
  artwork text not null,
  unlock_requirements jsonb not null check (unlock_requirements ? 'metric' and unlock_requirements ? 'threshold'),
  xp_reward integer not null default 100 check (xp_reward > 0),
  xp_to_evolve integer not null default 500 check (xp_to_evolve > 0),
  max_evolution_stage smallint not null default 3 check (max_evolution_stage between 2 and 3)
);

alter table public.fitness_dex_creatures enable row level security;
revoke all on public.fitness_dex_creatures from anon, authenticated;
grant select on public.fitness_dex_creatures to authenticated;

drop policy if exists fitness_dex_catalog_read on public.fitness_dex_creatures;
create policy fitness_dex_catalog_read on public.fitness_dex_creatures
  for select to authenticated using (true);

insert into public.fitness_dex_creatures
  (id, number, name, element_type, rarity, description, artwork, unlock_requirements, xp_reward, xp_to_evolve, max_evolution_stage)
values
  (1, 1, 'Cindercub', 'Flame', 'Common', 'A bright-eyed ember cub that turns warm-up energy into steady courage.', '/dex/fitness-dex.svg#creature-01-stage-1', '{"metric":"workouts","threshold":1}', 100, 500, 3),
  (2, 2, 'Brookbit', 'Tide', 'Common', 'This little river scout gets stronger each time you return to your training path.', '/dex/fitness-dex.svg#creature-02-stage-1', '{"metric":"workouts","threshold":3}', 100, 500, 3),
  (3, 3, 'Mossmender', 'Grove', 'Common', 'A gentle garden keeper who celebrates every nourishing choice.', '/dex/fitness-dex.svg#creature-03-stage-1', '{"metric":"nutrition_entries","threshold":1}', 100, 500, 3),
  (4, 4, 'Voltkit', 'Spark', 'Common', 'A quick-footed spark sprite that zips brighter with every meal logged.', '/dex/fitness-dex.svg#creature-04-stage-1', '{"metric":"nutrition_entries","threshold":5}', 100, 500, 3),
  (5, 5, 'Pebblekin', 'Stone', 'Common', 'A sturdy pocket guardian, inspired by the first stones lifted on a strength journey.', '/dex/fitness-dex.svg#creature-05-stage-1', '{"metric":"strength_max","threshold":25}', 100, 500, 3),
  (6, 6, 'Gustlet', 'Gale', 'Uncommon', 'A tiny cloud-runner that appears when your effort carries across three days.', '/dex/fitness-dex.svg#creature-06-stage-1', '{"metric":"streak_days","threshold":3}', 100, 500, 3),
  (7, 7, 'Flarehorn', 'Flame', 'Uncommon', 'Its warm crown glows after five completed workouts.', '/dex/fitness-dex.svg#creature-07-stage-1', '{"metric":"workouts","threshold":5}', 100, 500, 3),
  (8, 8, 'Lumenfin', 'Tide', 'Uncommon', 'A lantern-finned swimmer that lights the way through ten thoughtful food logs.', '/dex/fitness-dex.svg#creature-08-stage-1', '{"metric":"nutrition_entries","threshold":10}', 100, 500, 3),
  (9, 9, 'Brambletusk', 'Grove', 'Uncommon', 'A forest trailblazer with strong roots and a fifty-pound strength milestone.', '/dex/fitness-dex.svg#creature-09-stage-1', '{"metric":"strength_max","threshold":50}', 100, 500, 3),
  (10, 10, 'Obsidian Mote', 'Stone', 'Rare', 'A polished stone wisp formed by a full week of showing up for yourself.', '/dex/fitness-dex.svg#creature-10-stage-1', '{"metric":"completed_weeks","threshold":1}', 100, 500, 3),
  (11, 11, 'Arcfawn', 'Spark', 'Rare', 'A nimble antlered runner whose sparks trace ten finished workouts.', '/dex/fitness-dex.svg#creature-11-stage-1', '{"metric":"workouts","threshold":10}', 100, 500, 3),
  (12, 12, 'Cirruskip', 'Gale', 'Rare', 'A playful sky-hopper that follows a five-day streak of movement.', '/dex/fitness-dex.svg#creature-12-stage-1', '{"metric":"streak_days","threshold":5}', 100, 500, 3),
  (13, 13, 'Solshell', 'Flame', 'Rare', 'A sun-backed wanderer that shines after twenty nourishing entries.', '/dex/fitness-dex.svg#creature-13-stage-1', '{"metric":"nutrition_entries","threshold":20}', 100, 500, 3),
  (14, 14, 'Deepglint', 'Tide', 'Rare', 'A deepwater guardian with a glassy crest, earned at a seventy-five-pound strength milestone.', '/dex/fitness-dex.svg#creature-14-stage-1', '{"metric":"strength_max","threshold":75}', 100, 500, 3),
  (15, 15, 'Elderbark', 'Grove', 'Epic', 'An ancient grove spirit that honors two complete weeks of consistent training.', '/dex/fitness-dex.svg#creature-15-stage-1', '{"metric":"completed_weeks","threshold":2}', 100, 500, 3),
  (16, 16, 'Tremorox', 'Stone', 'Epic', 'A broad-shouldered ridge beast awakened by twenty completed workouts.', '/dex/fitness-dex.svg#creature-16-stage-1', '{"metric":"workouts","threshold":20}', 100, 500, 3),
  (17, 17, 'Stormskip', 'Spark', 'Epic', 'A nimble storm spirit that celebrates a full seven-day movement streak.', '/dex/fitness-dex.svg#creature-17-stage-1', '{"metric":"streak_days","threshold":7}', 100, 500, 3),
  (18, 18, 'Nectarune', 'Grove', 'Epic', 'A rare bloom keeper whose patterned petals open after thirty food logs.', '/dex/fitness-dex.svg#creature-18-stage-1', '{"metric":"nutrition_entries","threshold":30}', 100, 500, 3),
  (19, 19, 'Aetherglass', 'Gale', 'Legendary', 'A serene high-altitude sentinel, reached through a hundred-pound strength milestone.', '/dex/fitness-dex.svg#creature-19-stage-1', '{"metric":"strength_max","threshold":100}', 100, 500, 3),
  (20, 20, 'Dawnscale', 'Flame', 'Legendary', 'A radiant sunrise drake that marks fifty workouts completed on your own terms.', '/dex/fitness-dex.svg#creature-20-stage-1', '{"metric":"workouts","threshold":50}', 100, 500, 3)
on conflict (id) do nothing;

create table if not exists public.fitness_dex_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  creature_id integer not null references public.fitness_dex_creatures(id) on delete cascade,
  experience_points integer not null default 0 check (experience_points >= 0),
  evolution_stage smallint not null default 1 check (evolution_stage between 1 and 3),
  metrics_at_unlock jsonb not null default '{}'::jsonb,
  unlocked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, creature_id)
);

alter table public.fitness_dex_progress enable row level security;
revoke all on public.fitness_dex_progress from anon, authenticated;
grant select on public.fitness_dex_progress to authenticated;

drop policy if exists fitness_dex_progress_read_own on public.fitness_dex_progress;
create policy fitness_dex_progress_read_own on public.fitness_dex_progress
  for select to authenticated using (user_id = auth.uid());

create table if not exists public.fitness_dex_reward_claims (
  user_id uuid not null references auth.users(id) on delete cascade,
  milestone_key text not null,
  creature_id integer not null references public.fitness_dex_creatures(id),
  claimed_at timestamptz not null default now(),
  primary key (user_id, milestone_key)
);

alter table public.fitness_dex_reward_claims enable row level security;
revoke all on public.fitness_dex_reward_claims from anon, authenticated;

create or replace function private.process_fitness_dex(p_user_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_metrics jsonb;
  v_creature record;
  v_progress record;
  v_inserted boolean;
  v_xp integer;
  v_stage smallint;
  v_strength numeric := 0;
  v_streak integer := 0;
  v_workouts integer := 0;
  v_nutrition_entries integer := 0;
  v_completed_weeks integer := 0;
begin
  if jsonb_typeof(p_data) <> 'object' then
    return;
  end if;

  if coalesce(p_data->>'sessions', '') ~ '^[0-9]+$' then
    v_workouts := (p_data->>'sessions')::integer;
  end if;

  if jsonb_typeof(p_data->'nutritionEntries') = 'array' then
    v_nutrition_entries := jsonb_array_length(p_data->'nutritionEntries');
  end if;

  if jsonb_typeof(p_data->'completedWeeks') = 'array' then
    v_completed_weeks := jsonb_array_length(p_data->'completedWeeks');
  end if;

  select coalesce(max((exercise.value->>'weight')::numeric), 0)
    into v_strength
  from pg_catalog.jsonb_array_elements(
    case when jsonb_typeof(p_data->'workoutHistory') = 'array'
      then p_data->'workoutHistory' else '[]'::jsonb end
  ) as history(value)
  cross join lateral pg_catalog.jsonb_array_elements(
    case when jsonb_typeof(history.value->'exercises') = 'array'
      then history.value->'exercises' else '[]'::jsonb end
  ) as exercise(value)
  where coalesce(exercise.value->>'weight', '') ~ '^[0-9]+(\.[0-9]+)?$';

  with recorded_dates as (
    select distinct (entry.value #>> '{}')::date as workout_date
    from pg_catalog.jsonb_array_elements(
      case when jsonb_typeof(p_data->'monthlyWorkoutDates') = 'array'
        then p_data->'monthlyWorkoutDates' else '[]'::jsonb end
    ) as entry(value)
    where entry.value #>> '{}' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    union
    select distinct (entry.value->>'date')::date
    from pg_catalog.jsonb_array_elements(
      case when jsonb_typeof(p_data->'workoutHistory') = 'array'
        then p_data->'workoutHistory' else '[]'::jsonb end
    ) as entry(value)
    where coalesce(entry.value->>'date', '') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
  ),
  streak_groups as (
    select workout_date - row_number() over (order by workout_date)::integer as group_date
    from recorded_dates
  )
  select coalesce(max(day_count), 0)::integer into v_streak
  from (
    select count(*) as day_count
    from streak_groups
    group by group_date
  ) streaks;

  v_metrics := pg_catalog.jsonb_build_object(
    'workouts', v_workouts,
    'nutrition_entries', v_nutrition_entries,
    'strength_max', v_strength,
    'streak_days', v_streak,
    'completed_weeks', v_completed_weeks
  );

  for v_creature in
    select c.id, c.unlock_requirements, c.xp_reward, c.xp_to_evolve, c.max_evolution_stage
    from public.fitness_dex_creatures c
    order by c.number
  loop
    if coalesce((v_metrics->>(v_creature.unlock_requirements->>'metric'))::numeric, 0)
      >= (v_creature.unlock_requirements->>'threshold')::numeric then
      v_inserted := false;
      insert into public.fitness_dex_reward_claims (user_id, milestone_key, creature_id)
      values (p_user_id, 'creature-' || v_creature.id::text, v_creature.id)
      on conflict (user_id, milestone_key) do nothing
      returning true into v_inserted;

      if v_inserted then
        insert into public.fitness_dex_progress
          (user_id, creature_id, experience_points, evolution_stage, metrics_at_unlock)
        values (p_user_id, v_creature.id, v_creature.xp_reward, 1, v_metrics)
        on conflict (user_id, creature_id) do nothing;
      end if;
    end if;
  end loop;

  for v_progress in
    select p.creature_id, p.experience_points, p.evolution_stage, p.metrics_at_unlock,
      c.xp_reward, c.xp_to_evolve, c.max_evolution_stage
    from public.fitness_dex_progress p
    join public.fitness_dex_creatures c on c.id = p.creature_id
    where p.user_id = p_user_id
  loop
    v_xp := v_progress.xp_reward
      + greatest(0, v_workouts - coalesce((v_progress.metrics_at_unlock->>'workouts')::integer, 0)) * 100
      + greatest(0, v_nutrition_entries - coalesce((v_progress.metrics_at_unlock->>'nutrition_entries')::integer, 0)) * 20
      + greatest(0, v_strength - coalesce((v_progress.metrics_at_unlock->>'strength_max')::numeric, 0))::integer * 2
      + greatest(0, v_completed_weeks - coalesce((v_progress.metrics_at_unlock->>'completed_weeks')::integer, 0)) * 100
      + greatest(0, v_streak - coalesce((v_progress.metrics_at_unlock->>'streak_days')::integer, 0)) * 25;
    v_xp := greatest(v_progress.experience_points, v_xp);
    v_stage := least(
      v_progress.max_evolution_stage,
      1 + floor(v_xp::numeric / v_progress.xp_to_evolve)::smallint
    );
    v_stage := greatest(v_progress.evolution_stage, v_stage);

    update public.fitness_dex_progress
    set experience_points = v_xp,
      evolution_stage = v_stage,
      updated_at = pg_catalog.now()
    where user_id = p_user_id
      and creature_id = v_progress.creature_id
      and (experience_points <> v_xp or evolution_stage <> v_stage);
  end loop;
end;
$$;

revoke all on function private.process_fitness_dex(uuid, jsonb) from public, anon, authenticated;

create or replace function public.sync_fitness_dex()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_data jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in to sync your Fitness Dex';
  end if;

  select p.data into v_data
  from public.member_profiles p
  where p.user_id = v_user_id;

  if not found then
    raise exception 'Member profile not found';
  end if;

  perform private.process_fitness_dex(v_user_id, v_data);

  return pg_catalog.jsonb_build_object(
    'unlocked_count',
    (select count(*) from public.fitness_dex_progress p where p.user_id = v_user_id)
  );
end;
$$;

revoke all on function public.sync_fitness_dex() from public, anon;
grant execute on function public.sync_fitness_dex() to authenticated;

create or replace function private.sync_fitness_dex_on_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.process_fitness_dex(new.user_id, new.data);
  return new;
end;
$$;

revoke all on function private.sync_fitness_dex_on_profile_change() from public, anon, authenticated;

drop trigger if exists sync_fitness_dex_after_profile_write on public.member_profiles;
create trigger sync_fitness_dex_after_profile_write
after insert or update of data on public.member_profiles
for each row execute function private.sync_fitness_dex_on_profile_change();

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    begin
      execute 'alter publication supabase_realtime add table public.fitness_dex_progress';
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;

commit;
