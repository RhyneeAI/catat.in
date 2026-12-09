-- ============================================================================
-- CATAT.IN Supabase Database & Storage Schema
-- Run this script in the Supabase Dashboard -> SQL Editor
-- ============================================================================

-- 1. Helper function to automatically update `updated_at`
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ============================================================================
-- 2. PROFILES TABLE
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = id);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = id);

-- Automatically create a profile row when a new user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;

  -- Seed default categories for new users
  insert into public.categories (user_id, name, icon)
  values
    (new.id, 'Kuliah', 'school'),
    (new.id, 'Kerja', 'briefcase'),
    (new.id, 'Pribadi', 'user')
  on conflict (user_id, name) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 3. CATEGORIES TABLE
-- ============================================================================
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text,
  color text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create index if not exists idx_categories_user_id on public.categories(user_id);

alter table public.categories enable row level security;

drop policy if exists "Users can manage own categories" on public.categories;
create policy "Users can manage own categories"
  on public.categories for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 4. NOTES TABLE (Rich JSON Blocks + Soft Delete Trash)
-- ============================================================================
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  title text not null default '',
  -- Array of rich blocks: paragraph, heading, lead, callout, checklist, image
  content jsonb not null default '[]'::jsonb,
  labels text[] not null default '{}',
  color_tint text not null default '#FFFFFF',
  is_pinned boolean not null default false,
  word_count integer not null default 0,
  deleted_at timestamptz, -- NULL = active note; NON-NULL = in Trash (30-day retention)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_notes_active
  on public.notes(user_id, is_pinned desc, updated_at desc)
  where deleted_at is null;

create index if not exists idx_notes_trash
  on public.notes(user_id, deleted_at desc)
  where deleted_at is not null;

drop trigger if exists trg_notes_updated_at on public.notes;
create trigger trg_notes_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

alter table public.notes enable row level security;

drop policy if exists "Users can manage own notes" on public.notes;
create policy "Users can manage own notes"
  on public.notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 5. STORAGE BUCKET FOR NOTE IMAGES (`note-attachments`)
-- Files should be stored at path: <user_id>/<note_id>/<filename>
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('note-attachments', 'note-attachments', true)
on conflict (id) do nothing;

drop policy if exists "Users can upload own note attachments" on storage.objects;
create policy "Users can upload own note attachments"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'note-attachments'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can update own note attachments" on storage.objects;
create policy "Users can update own note attachments"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'note-attachments'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users can delete own note attachments" on storage.objects;
create policy "Users can delete own note attachments"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'note-attachments'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Public read access for note attachments" on storage.objects;
create policy "Public read access for note attachments"
  on storage.objects for select
  to public
  using (bucket_id = 'note-attachments');

-- ============================================================================
-- 6. USER DEVICES TABLE (Max 2 Active Devices Per Account)
-- ============================================================================
create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null,
  device_name text not null,
  platform text not null,
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create index if not exists idx_user_devices_user_id
  on public.user_devices(user_id, last_active_at desc);

alter table public.user_devices enable row level security;

drop policy if exists "Users can manage own devices" on public.user_devices;
create policy "Users can manage own devices"
  on public.user_devices for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ============================================================================
-- 7. OPTIONAL: AUTO-PURGE TRASH AFTER 30 DAYS (pg_cron)
-- Enable `pg_cron` in Supabase Dashboard -> Database -> Extensions first,
-- then run the statement below.
-- ============================================================================
-- select cron.schedule(
--   'purge-expired-trash-notes',
--   '0 2 * * *', -- Runs daily at 02:00 UTC
--   $$
--     delete from public.notes
--     where deleted_at is not null
--       and deleted_at < now() - interval '30 days';
--   $$
-- );
