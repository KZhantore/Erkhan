-- Главное фото сайта (фон первого экрана на главной), меняется в админке → «Главное фото».
-- Запустите один раз в Supabase → SQL Editor (после supabase-tours.sql). Повторный запуск безопасен.
-- Фото хранятся в том же хранилище, что и фото туров (tour-images).
-- Пустое значение = стандартное фото из папки images.

create table if not exists public.site_settings (
  id text primary key check (id in ('hero', 'hero_mobile')),
  image text not null default ''
    check (image = '' or image ~ '^(images/[A-Za-z0-9._-]+|https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/tour-images/[A-Za-z0-9._-]+)$'),
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values ('hero'), ('hero_mobile') on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop trigger if exists site_settings_touch_updated_at on public.site_settings;
create trigger site_settings_touch_updated_at before update on public.site_settings
  for each row execute function private.touch_updated_at();

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
  on public.site_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings"
  on public.site_settings for update to authenticated
  using (private.is_site_admin()) with check (private.is_site_admin());

revoke all on public.site_settings from anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant update (image) on public.site_settings to authenticated;
