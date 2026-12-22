-- Private, revision-controlled learning snapshots. Only the owner can read.
create table if not exists public.career_lab_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and payload->>'version' is not distinct from '1'
    and octet_length(payload::text) <= 2097152
  ),
  updated_at timestamptz not null default now()
);

alter table public.career_lab_progress enable row level security;
revoke all on table public.career_lab_progress from anon, authenticated;
grant select on table public.career_lab_progress to authenticated;
create policy "Owner reads own career lab state"
on public.career_lab_progress for select to authenticated
using ((select auth.uid()) = user_id);

-- A constrained CAS write: neither a caller-supplied user ID nor a service key.
-- Return 40001 on a revision conflict. The client must fetch, merge, and retry.
create schema if not exists career_lab_private;
revoke all on schema career_lab_private from public, anon, authenticated;
grant usage on schema career_lab_private to authenticated;

create or replace function career_lab_private.career_lab_write(p_expected bigint, p_payload jsonb)
returns table(revision bigint, payload jsonb, updated_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Sign-in required' using errcode = '42501'; end if;
  if p_expected < 0 or p_expected is null or p_payload is null
     or jsonb_typeof(p_payload) <> 'object' or p_payload->>'version' is distinct from '1'
     or octet_length(p_payload::text) > 2097152
  then raise exception 'Invalid learning snapshot' using errcode = '22023'; end if;

  if p_expected = 0 then
    return query insert into public.career_lab_progress as cp(user_id, revision, payload)
    values (actor, 1, p_payload)
    on conflict (user_id) do nothing
    returning cp.revision, cp.payload, cp.updated_at;
  else
    return query update public.career_lab_progress as cp
       set revision = cp.revision + 1, payload = p_payload, updated_at = now()
       where cp.user_id = actor and cp.revision = p_expected
       returning cp.revision, cp.payload, cp.updated_at;
  end if;
  if not found then raise exception 'Revision conflict' using errcode = '40001'; end if;
end;
$$;

revoke all on function career_lab_private.career_lab_write(bigint, jsonb) from public, anon, authenticated;
grant execute on function career_lab_private.career_lab_write(bigint, jsonb) to authenticated;

-- Public API wrapper runs with caller privileges; the narrow privileged implementation
-- stays in a non-exposed schema.
create or replace function public.career_lab_write(p_expected bigint, p_payload jsonb)
returns table(revision bigint, payload jsonb, updated_at timestamptz)
language sql security invoker set search_path = ''
as $$ select * from career_lab_private.career_lab_write(p_expected, p_payload) $$;
revoke all on function public.career_lab_write(bigint, jsonb) from public, anon, authenticated;
grant execute on function public.career_lab_write(bigint, jsonb) to authenticated;
