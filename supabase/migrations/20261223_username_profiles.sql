-- Independent account identity: learning snapshots and existing users are not changed.
create table public.career_lab_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9][a-z0-9_]{2,23}$')
);
alter table public.career_lab_profiles enable row level security;
revoke all on public.career_lab_profiles from public, anon, authenticated;
grant select, insert on public.career_lab_profiles to authenticated;
grant update(username) on public.career_lab_profiles to authenticated;
create policy "Profile owner reads" on public.career_lab_profiles for select to authenticated
using ((select auth.uid())=user_id);
create policy "Profile owner creates" on public.career_lab_profiles for insert to authenticated
with check ((select auth.uid())=user_id);
create policy "Profile owner renames" on public.career_lab_profiles for update to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

create function public.career_lab_set_username(p_username text)
returns text language plpgsql security invoker set search_path=''
as $$
declare actor uuid := auth.uid(); canonical text := lower(btrim(p_username)); saved text;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if canonical is null or canonical !~ '^[a-z0-9][a-z0-9_]{2,23}$' then
    raise exception 'Use 3–24 lowercase letters, numbers or underscores, starting with a letter or number' using errcode='22023';
  end if;
  insert into public.career_lab_profiles(user_id,username) values(actor,canonical)
    on conflict(user_id) do update set username=excluded.username
    returning username into saved;
  return saved;
end;
$$;
revoke all on function public.career_lab_set_username(text) from public, anon, authenticated;
grant execute on function public.career_lab_set_username(text) to authenticated;

-- The pre-login endpoint is intentionally public; its lookup and rate counters
-- are PRIVATE. Only the server-side service account can resolve login identifiers.
create table career_lab_private.username_login_limits (
  bucket timestamptz not null,
  scope text not null,
  attempts integer not null check(attempts > 0),
  primary key (bucket,scope)
);
alter table career_lab_private.username_login_limits enable row level security;
revoke all on career_lab_private.username_login_limits from public, anon, authenticated;

create function career_lab_private.username_login_lookup(p_username text)
returns table(allowed boolean,email text)
language plpgsql security definer set search_path=''
as $$
declare canonical text := lower(btrim(p_username)); current_bucket timestamptz := date_trunc('minute',now());
        global_count integer; username_count integer;
begin
  if canonical is null or canonical !~ '^[a-z0-9][a-z0-9_]{2,23}$' then
    return query select false,null::text; return;
  end if;
  delete from career_lab_private.username_login_limits where bucket < current_bucket-interval '1 hour';
  insert into career_lab_private.username_login_limits as l(bucket,scope,attempts)
  values(current_bucket,'global',1)
  on conflict(bucket,scope) do update set attempts=l.attempts+1
  returning attempts into global_count;
  if global_count>120 then return query select false,null::text; return; end if;
  insert into career_lab_private.username_login_limits as l(bucket,scope,attempts)
  values(current_bucket,'u:'||canonical,1)
  on conflict(bucket,scope) do update set attempts=l.attempts+1
  returning attempts into username_count;
  if username_count>10 then return query select false,null::text; return; end if;
  return query select true,(select u.email::text
    from public.career_lab_profiles p join auth.users u on u.id=p.user_id
    where p.username=canonical);
end;
$$;
revoke all on function career_lab_private.username_login_lookup(text) from public, anon, authenticated;
grant usage on schema career_lab_private to service_role;
grant execute on function career_lab_private.username_login_lookup(text) to service_role;
create function public.career_lab_username_lookup(p_username text)
returns table(allowed boolean,email text)
language sql security invoker set search_path=''
as $$ select * from career_lab_private.username_login_lookup(p_username) $$;
revoke all on function public.career_lab_username_lookup(text) from public, anon, authenticated, service_role;
grant execute on function public.career_lab_username_lookup(text) to service_role;
