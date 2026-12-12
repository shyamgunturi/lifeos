-- LifeOS plans, storage limits and Nova allowance.
-- Supabase → SQL Editor → New query → paste → Run. Safe to run more than once.
-- Run security.sql first. Limits are enforced by the database, so they cannot be bypassed from the app.
--
--   Free : 10 documents (5 MB each, 50 MB in total), 30 Nova messages a day
--   Pro  : 500 documents, 300 Nova messages a day (not on sale yet; set only by the server)

-- 1. Each user's plan. Users can READ their own plan but never change it.
create table if not exists public.lifeos_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan text not null default 'free' check (plan in ('free', 'pro')),
  updated_at timestamptz not null default now()
);
alter table public.lifeos_plans enable row level security;
drop policy if exists "plan_owner_select" on public.lifeos_plans;
create policy "plan_owner_select" on public.lifeos_plans for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.lifeos_plans from anon, authenticated;

-- 2. Daily Nova usage. Read-only for the owner; only the function below writes it.
create table if not exists public.lifeos_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  nova integer not null default 0,
  primary key (user_id, day)
);
alter table public.lifeos_usage enable row level security;
drop policy if exists "usage_owner_select" on public.lifeos_usage;
create policy "usage_owner_select" on public.lifeos_usage for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.lifeos_usage from anon, authenticated;

-- 3. Limits per plan, in one place.
create or replace function public.lifeos_limits(p text)
returns jsonb language sql immutable set search_path = '' as $$
  select case p
    when 'pro' then jsonb_build_object('plan', 'pro', 'max_docs', 500, 'max_file_mb', 5, 'nova_per_day', 300)
    else jsonb_build_object('plan', 'free', 'max_docs', 10, 'max_file_mb', 5, 'nova_per_day', 30)
  end;
$$;

create or replace function public.lifeos_plan_of(uid uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select plan from public.lifeos_plans where user_id = uid), 'free');
$$;
revoke all on function public.lifeos_plan_of(uuid) from public, anon, authenticated;

-- 4. The signed-in user's plan, limits and usage (for the app to display).
create or replace function public.my_plan()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  return public.lifeos_limits(public.lifeos_plan_of(uid)) || jsonb_build_object(
    'docs_used', (select count(*) from storage.objects
                  where bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = uid::text),
    'nova_used_today', coalesce((select nova from public.lifeos_usage where user_id = uid and day = current_date), 0)
  );
end;
$$;
revoke all on function public.my_plan() from public, anon;
grant execute on function public.my_plan() to authenticated;

-- 5. Counts one Nova message; refuses once today's allowance is used up.
create or replace function public.consume_nova()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  lim integer;
  used integer;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  lim := (public.lifeos_limits(public.lifeos_plan_of(uid)) ->> 'nova_per_day')::integer;
  insert into public.lifeos_usage as u (user_id, day, nova) values (uid, current_date, 1)
    on conflict (user_id, day) do update set nova = u.nova + 1 where u.nova < lim
    returning u.nova into used;
  if used is null then
    return jsonb_build_object('allowed', false, 'limit', lim);
  end if;
  return jsonb_build_object('allowed', true, 'used', used, 'limit', lim);
end;
$$;
revoke all on function public.consume_nova() from public, anon;
grant execute on function public.consume_nova() to authenticated;

-- 6. Storage: per-file size cap on the bucket, and a per-plan file count on every upload.
update storage.buckets set file_size_limit = 5 * 1024 * 1024 where id = 'lifeos-documents';

drop function if exists public.lifeos_doc_slot_free(uuid);
create or replace function public.lifeos_doc_slot_free()
returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and
         (select count(*) from storage.objects
          where bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text)
         < (public.lifeos_limits(public.lifeos_plan_of(auth.uid())) ->> 'max_docs')::integer;
$$;
revoke all on function public.lifeos_doc_slot_free() from public, anon;
grant execute on function public.lifeos_doc_slot_free() to authenticated;

drop policy if exists "lifeos_docs_insert" on storage.objects;
create policy "lifeos_docs_insert" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'lifeos-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.lifeos_doc_slot_free()
  );

-- Uploads may not overwrite (upsert) to dodge the count: updates may not move files elsewhere.
drop policy if exists "lifeos_docs_update" on storage.objects;
create policy "lifeos_docs_update" on storage.objects for update to authenticated
  using (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text);
