begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.pokemon_dex_catalog (
  number smallint primary key check (number between 1 and 18),
  name text not null unique,
  types text[] not null,
  unlock_metric text not null check (unlock_metric in ('workouts', 'nutrition_entries', 'strength_max', 'completed_weeks')),
  unlock_threshold integer not null check (unlock_threshold > 0),
  unlock_hint text not null
);

alter table public.pokemon_dex_catalog enable row level security;
revoke all on public.pokemon_dex_catalog from anon, authenticated;
grant select on public.pokemon_dex_catalog to authenticated;

drop policy if exists pokemon_dex_catalog_read on public.pokemon_dex_catalog;
create policy pokemon_dex_catalog_read on public.pokemon_dex_catalog
  for select to authenticated using (true);

insert into public.pokemon_dex_catalog (number, name, types, unlock_metric, unlock_threshold, unlock_hint)
values
  (1, 'Bulbasaur', array['Grass', 'Poison'], 'workouts', 1, 'Complete 1 workout'),
  (2, 'Ivysaur', array['Grass', 'Poison'], 'workouts', 3, 'Complete 3 workouts'),
  (3, 'Venusaur', array['Grass', 'Poison'], 'workouts', 10, 'Complete 10 workouts'),
  (4, 'Charmander', array['Fire'], 'nutrition_entries', 1, 'Log 1 food entry'),
  (5, 'Charmeleon', array['Fire'], 'nutrition_entries', 5, 'Log 5 food entries'),
  (6, 'Charizard', array['Fire', 'Flying'], 'nutrition_entries', 15, 'Log 15 food entries'),
  (7, 'Squirtle', array['Water'], 'strength_max', 10, 'Record a 10 lb lift in a completed workout'),
  (8, 'Wartortle', array['Water'], 'strength_max', 25, 'Record a 25 lb lift in a completed workout'),
  (9, 'Blastoise', array['Water'], 'strength_max', 50, 'Record a 50 lb lift in a completed workout'),
  (10, 'Caterpie', array['Bug'], 'workouts', 2, 'Complete 2 workouts'),
  (11, 'Metapod', array['Bug'], 'workouts', 5, 'Complete 5 workouts'),
  (12, 'Butterfree', array['Bug', 'Flying'], 'workouts', 15, 'Complete 15 workouts'),
  (13, 'Weedle', array['Bug', 'Poison'], 'nutrition_entries', 3, 'Log 3 food entries'),
  (14, 'Kakuna', array['Bug', 'Poison'], 'nutrition_entries', 10, 'Log 10 food entries'),
  (15, 'Beedrill', array['Bug', 'Poison'], 'nutrition_entries', 20, 'Log 20 food entries'),
  (16, 'Pidgey', array['Normal', 'Flying'], 'completed_weeks', 1, 'Complete a full 7-workout week'),
  (17, 'Pidgeotto', array['Normal', 'Flying'], 'completed_weeks', 2, 'Complete 2 full 7-workout weeks'),
  (18, 'Pidgeot', array['Normal', 'Flying'], 'workouts', 30, 'Complete 30 workouts')
on conflict (number) do update
set name = excluded.name,
  types = excluded.types,
  unlock_metric = excluded.unlock_metric,
  unlock_threshold = excluded.unlock_threshold,
  unlock_hint = excluded.unlock_hint;

create table if not exists public.pokemon_dex_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  pokemon_number smallint not null references public.pokemon_dex_catalog(number) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, pokemon_number)
);

alter table public.pokemon_dex_progress enable row level security;
revoke all on public.pokemon_dex_progress from anon, authenticated;
grant select on public.pokemon_dex_progress to authenticated;

drop policy if exists pokemon_dex_progress_read_own on public.pokemon_dex_progress;
create policy pokemon_dex_progress_read_own on public.pokemon_dex_progress
  for select to authenticated using (user_id = auth.uid());

create or replace function private.process_pokemon_dex(p_user_id uuid, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pokemon record;
  v_workouts integer := 0;
  v_nutrition_entries integer := 0;
  v_strength numeric := 0;
  v_completed_weeks integer := 0;
  v_metric_value integer := 0;
begin
  if jsonb_typeof(p_data) <> 'object' then
    return;
  end if;

  if coalesce(p_data->>'sessions', '') ~ '^[0-9]{1,6}$' then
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
  where coalesce(exercise.value->>'weight', '') ~ '^[0-9]{1,5}(\.[0-9]{1,2})?$';

  for v_pokemon in
    select number, unlock_metric, unlock_threshold
    from public.pokemon_dex_catalog
    order by number
  loop
    v_metric_value := case v_pokemon.unlock_metric
      when 'workouts' then v_workouts
      when 'nutrition_entries' then v_nutrition_entries
      when 'strength_max' then floor(v_strength)::integer
      when 'completed_weeks' then v_completed_weeks
      else 0
    end;

    if v_metric_value >= v_pokemon.unlock_threshold then
      insert into public.pokemon_dex_progress (user_id, pokemon_number)
      values (p_user_id, v_pokemon.number)
      on conflict (user_id, pokemon_number) do nothing;
    end if;
  end loop;
end;
$$;

revoke all on function private.process_pokemon_dex(uuid, jsonb) from public, anon, authenticated;

create or replace function public.sync_pokemon_dex()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_data jsonb;
begin
  if v_user_id is null then
    raise exception 'Sign in to sync your Pokédex';
  end if;

  select lower(coalesce(u.email, ''))
  into v_email
  from auth.users u
  where u.id = v_user_id;

  if coalesce(v_email, '') <> 'bzarinetchi@gmail.com' then
    raise exception 'Pokédex is not available for this account';
  end if;

  select p.data into v_data
  from public.member_profiles p
  where p.user_id = v_user_id;

  if not found then
    raise exception 'Member profile not found';
  end if;

  perform private.process_pokemon_dex(v_user_id, v_data);

  return pg_catalog.jsonb_build_object(
    'unlocked_count',
    (select count(*) from public.pokemon_dex_progress p where p.user_id = v_user_id)
  );
end;
$$;

revoke all on function public.sync_pokemon_dex() from public, anon;
grant execute on function public.sync_pokemon_dex() to authenticated;

create or replace function private.sync_pokemon_dex_on_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  select lower(coalesce(u.email, ''))
  into v_email
  from auth.users u
  where u.id = new.user_id;

  if v_email = 'bzarinetchi@gmail.com' then
    perform private.process_pokemon_dex(new.user_id, new.data);
  end if;

  return new;
end;
$$;

revoke all on function private.sync_pokemon_dex_on_profile_change() from public, anon, authenticated;

drop trigger if exists sync_pokemon_dex_after_profile_write on public.member_profiles;
create trigger sync_pokemon_dex_after_profile_write
after insert or update of data on public.member_profiles
for each row execute function private.sync_pokemon_dex_on_profile_change();

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    begin
      execute 'alter publication supabase_realtime add table public.pokemon_dex_progress';
    exception when duplicate_object then
      null;
    end;
  end if;
end;
$$;

commit;
