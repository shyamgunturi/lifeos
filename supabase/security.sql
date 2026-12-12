-- LifeOS security hardening — run BEFORE making the app public.
-- Then run plans.sql and delete_account.sql (always run plans.sql AFTER this file:
-- it adds the per-plan storage limit to the upload policy that this file resets).
-- Supabase → SQL Editor → New query → paste → Run. Safe to run more than once.
--
-- What it does:
--   1. Turns on Row Level Security (RLS) for every LifeOS table.
--   2. Replaces each table's policies with "owner only" rules: a signed-in user can
--      read, add, change and delete ONLY rows whose user_id is their own id.
--   3. Makes the documents storage bucket private, and lets each user reach only
--      files inside their own folder (<user id>/...), which is how LifeOS uploads.
--
-- Afterwards, the check query at the bottom should show rls_enabled = true and
-- 4 policies for every table.

do $$
declare
  t text;
  p record;
  tables text[] := array[
    'tasks',
    'planner_events',
    'lifeos_goals',
    'goal_milestones',
    'finance_transactions',
    'finance_budgets',
    'lifeos_documents',
    'lifeos_ai_messages',
    'career_applications'
  ];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is null then
      raise notice 'Skipping %, table not found', t;
      continue;
    end if;

    execute format('alter table public.%I enable row level security', t);

    -- Remove any older/looser policies so only the owner rules below remain.
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I', p.policyname, t);
    end loop;

    execute format('create policy "owner_select" on public.%I for select to authenticated using (auth.uid() = user_id)', t);
    execute format('create policy "owner_insert" on public.%I for insert to authenticated with check (auth.uid() = user_id)', t);
    execute format('create policy "owner_update" on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
    execute format('create policy "owner_delete" on public.%I for delete to authenticated using (auth.uid() = user_id)', t);
  end loop;
end $$;

-- Storage: private bucket, per-user folders.
update storage.buckets set public = false where id = 'lifeos-documents';

drop policy if exists "lifeos_docs_select" on storage.objects;
drop policy if exists "lifeos_docs_insert" on storage.objects;
drop policy if exists "lifeos_docs_update" on storage.objects;
drop policy if exists "lifeos_docs_delete" on storage.objects;

create policy "lifeos_docs_select" on storage.objects for select to authenticated
  using (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lifeos_docs_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lifeos_docs_update" on storage.objects for update to authenticated
  using (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "lifeos_docs_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'lifeos-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- Check: every LifeOS table should show rls_enabled = true and policies = 4.
select c.relname as table_name,
       c.relrowsecurity as rls_enabled,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policies
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('tasks','planner_events','lifeos_goals','goal_milestones','finance_transactions',
                    'finance_budgets','lifeos_documents','lifeos_ai_messages','career_applications')
order by 1;
