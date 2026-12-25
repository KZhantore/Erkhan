-- Отзывы гостей: форма на странице review.html, модерация в админке → «Отзывы».
-- Запустите один раз в Supabase → SQL Editor (после supabase-schema.sql). Повторный запуск безопасен.
--
-- Как устроено:
--   • любой посетитель может отправить отзыв — он попадает в базу со статусом «на проверке»;
--   • на сайте видны только отзывы, которые администратор опубликовал;
--   • контакт автора (если указан) виден только администратору;
--   • ограничения от спама: с одного IP — 3 отзыва в сутки, со всего сайта — 30 в час,
--     ссылки в тексте запрещены.

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  country text not null default '' check (char_length(country) <= 60),
  tour text not null default '' check (char_length(tour) <= 160),
  tour_id text not null default '' check (tour_id = '' or tour_id ~ '^[a-z0-9-]{1,40}$'),
  trip_month text not null default '' check (trip_month = '' or trip_month ~ '^\d{4}-\d{2}$'),
  rating int not null check (rating between 1 and 5),
  text text not null check (char_length(text) between 20 and 2000),
  contact text not null default '' check (char_length(contact) <= 200),
  lang text not null default 'ru' check (lang in ('ru', 'kk', 'en', 'tr', 'de', 'ko', 'zh')),
  status text not null default 'pending' check (status in ('pending', 'published', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists reviews_status_created on public.reviews (status, created_at desc);

alter table public.reviews enable row level security;

drop policy if exists "Public can submit reviews" on public.reviews;
create policy "Public can submit reviews"
  on public.reviews for insert to anon, authenticated
  with check (status = 'pending');

-- Посетители видят только опубликованные; администраторы — все.
-- (Отдельные правила: функция проверки администратора посетителям недоступна.)
drop policy if exists "Public can read published reviews" on public.reviews;
create policy "Public can read published reviews"
  on public.reviews for select to anon
  using (status = 'published');

drop policy if exists "Admins can read all reviews" on public.reviews;
create policy "Admins can read all reviews"
  on public.reviews for select to authenticated
  using (status = 'published' or private.is_site_admin());

drop policy if exists "Admins can update reviews" on public.reviews;
create policy "Admins can update reviews"
  on public.reviews for update to authenticated
  using (private.is_site_admin()) with check (private.is_site_admin());

drop policy if exists "Admins can delete reviews" on public.reviews;
create policy "Admins can delete reviews"
  on public.reviews for delete to authenticated
  using (private.is_site_admin());

-- Посетители не видят контакт автора: читать можно только эти колонки.
revoke all on public.reviews from anon, authenticated;
grant insert (name, country, tour, tour_id, trip_month, rating, text, contact, lang) on public.reviews to anon, authenticated;
grant select (id, name, country, tour, tour_id, trip_month, rating, text, lang, created_at) on public.reviews to anon;
grant select, update, delete on public.reviews to authenticated;

-- Ограничения от спама.
create schema if not exists private;
create table if not exists private.review_hits (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists review_hits_ip_time on private.review_hits (ip_hash, created_at);
revoke all on private.review_hits from anon, authenticated;

create or replace function private.limit_reviews()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_ip_day constant int := 3;
  site_hour  constant int := 30;
  headers json := nullif(current_setting('request.headers', true), '')::json;
  ip text := trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'x-real-ip', ''), ',', 1));
  ip_key text;
begin
  new.status := 'pending';
  if new.text ~* '(https?://|www\.|\.(com|ru|net|org|xyz|top)\M)' or new.name ~* '(https?://|www\.)' then
    raise exception 'links_not_allowed' using errcode = 'PT400', hint = 'Links are not allowed in reviews';
  end if;

  if (select count(*) from public.reviews where created_at > now() - interval '1 hour') >= site_hour then
    raise exception 'site_limit' using errcode = 'PT429', hint = 'Too many reviews right now';
  end if;

  if ip <> '' then
    ip_key := md5(ip || ':the-road-reviews');
    delete from private.review_hits where created_at < now() - interval '24 hours';
    if (select count(*) from private.review_hits
        where ip_hash = ip_key and created_at > now() - interval '24 hours') >= per_ip_day then
      raise exception 'ip_limit' using errcode = 'PT429', hint = 'Too many reviews from this address';
    end if;
    insert into private.review_hits (ip_hash) values (ip_key);
  end if;

  return new;
end;
$$;

drop trigger if exists limit_reviews on public.reviews;
create trigger limit_reviews
  before insert on public.reviews
  for each row execute function private.limit_reviews();
