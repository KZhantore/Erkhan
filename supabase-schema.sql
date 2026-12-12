-- Run once in the Supabase SQL Editor for the project configured in supabase-config.js.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  contact text not null check (char_length(contact) between 3 and 200),
  trip text not null default '' check (char_length(trip) <= 500),
  message text not null default '' check (char_length(message) <= 5000),
  status text not null default 'new' check (status in ('new', 'contacted', 'done')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.inquiries enable row level security;

create schema if not exists private;

create or replace function private.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a where a.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_site_admin() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.is_site_admin() to authenticated;

drop policy if exists "Public can submit inquiries" on public.inquiries;
create policy "Public can submit inquiries"
  on public.inquiries for insert to anon, authenticated
  with check (status = 'new');

drop policy if exists "Site admins can read inquiries" on public.inquiries;
create policy "Site admins can read inquiries"
  on public.inquiries for select to authenticated
  using (private.is_site_admin());

drop policy if exists "Site admins can update inquiries" on public.inquiries;
create policy "Site admins can update inquiries"
  on public.inquiries for update to authenticated
  using (private.is_site_admin()) with check (private.is_site_admin());

drop policy if exists "Site admins can delete inquiries" on public.inquiries;
create policy "Site admins can delete inquiries"
  on public.inquiries for delete to authenticated
  using (private.is_site_admin());

revoke all on public.admin_users from anon, authenticated;
revoke all on public.inquiries from anon, authenticated;
grant insert on public.inquiries to anon, authenticated;
grant select, update, delete on public.inquiries to authenticated;
