-- LifeOS Career module: job & internship application tracker.
-- Run once in Supabase → SQL Editor → New query → paste → Run.

create table if not exists public.career_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade default auth.uid(),
  company text not null,
  role text not null,
  status text not null default 'Saved'
    check (status in ('Saved', 'Applied', 'Interview', 'Offer', 'Rejected')),
  location text,
  link text,
  deadline date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists career_applications_user_idx
  on public.career_applications (user_id, status);

-- Row Level Security: every user sees and edits only their own applications.
alter table public.career_applications enable row level security;

drop policy if exists "Users read own applications" on public.career_applications;
create policy "Users read own applications" on public.career_applications
  for select using (auth.uid() = user_id);

drop policy if exists "Users add own applications" on public.career_applications;
create policy "Users add own applications" on public.career_applications
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users update own applications" on public.career_applications;
create policy "Users update own applications" on public.career_applications
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users delete own applications" on public.career_applications;
create policy "Users delete own applications" on public.career_applications
  for delete using (auth.uid() = user_id);
