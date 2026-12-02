begin;

create or replace function public.sync_fitness_dex()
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
    raise exception 'Sign in to sync your Fitness Dex';
  end if;

  select lower(coalesce(u.email, ''))
  into v_email
  from auth.users u
  where u.id = v_user_id;

  if v_email <> 'bzarinetchi@gmail.com' then
    raise exception 'Fitness Dex is not available for this account';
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
declare
  v_email text;
begin
  select lower(coalesce(u.email, ''))
  into v_email
  from auth.users u
  where u.id = new.user_id;

  if v_email = 'bzarinetchi@gmail.com' then
    perform private.process_fitness_dex(new.user_id, new.data);
  end if;

  return new;
end;
$$;

revoke all on function private.sync_fitness_dex_on_profile_change() from public, anon, authenticated;

commit;
