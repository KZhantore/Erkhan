-- Фото в отзывах: до 3 снимков к отзыву.
-- Запустите один раз в Supabase → SQL Editor (после supabase-reviews.sql). Повторный запуск безопасен.
--
-- Как устроено:
--   • посетитель может только ЗАГРУЗИТЬ фото (JPEG до 3 МБ, имя файла — случайный идентификатор);
--     смотреть список файлов, менять или удалять чужие фото нельзя;
--   • на сайте фото видны только у опубликованных отзывов;
--   • администратор может удалять фото (при удалении отзыва админка удаляет и его фото).

-- Хранилище для фото отзывов.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-photos', 'review-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = 3145728, allowed_mime_types = array['image/jpeg'];

drop policy if exists "Visitors upload review photos" on storage.objects;
create policy "Visitors upload review photos"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'review-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
  );

drop policy if exists "Admins delete review photos" on storage.objects;
create policy "Admins delete review photos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'review-photos' and private.is_site_admin());

-- Колонка со ссылками на фото: не больше 3, только из хранилища review-photos.
create or replace function private.valid_review_photos(photos text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(photos, 1), 0) <= 3
     and coalesce(bool_and(p ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/review-photos/[0-9a-f-]{36}\.jpg$'), true)
  from unnest(photos) as p;
$$;
grant usage on schema private to anon, authenticated;
grant execute on function private.valid_review_photos(text[]) to anon, authenticated;

alter table public.reviews add column if not exists photos text[] not null default '{}';
alter table public.reviews drop constraint if exists reviews_photos_check;
alter table public.reviews add constraint reviews_photos_check check (private.valid_review_photos(photos));

grant insert (photos) on public.reviews to anon, authenticated;
grant select (photos) on public.reviews to anon;
