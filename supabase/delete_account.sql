-- LifeOS: lets a signed-in user delete their own account (required by Google Play).
-- Supabase → SQL Editor → New query → paste → Run. Safe to run more than once.
--
-- The app first removes the user's uploaded files through Supabase Storage, then calls
-- this function, which deletes every row the user owns and finally the user's login.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  t text;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;

  -- Children before parents.
  foreach t in array array[
    'goal_milestones', 'lifeos_goals', 'tasks', 'planner_events', 'finance_transactions',
    'finance_budgets', 'lifeos_documents', 'lifeos_ai_messages', 'career_applications'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('delete from public.%I where user_id = $1', t) using uid;
    end if;
  end loop;

  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
