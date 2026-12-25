-- THE ROAD: редактируемые туры (цены, фото, описания).
-- Выполнить ОДИН РАЗ в Supabase → SQL Editor (после supabase-schema.sql).
-- Безопасно запускать повторно: существующие данные не затираются.

create table if not exists public.tours (
  id text primary key check (id ~ '^[a-z0-9-]{1,40}$'),
  sort int not null default 100,
  section text not null default 'group' check (section in ('group', 'private', 'photo')),
  title text not null check (char_length(title) between 1 and 160),
  subtitle text not null default '' check (char_length(subtitle) <= 200),
  days text not null default '' check (char_length(days) <= 40),
  format text not null default '' check (char_length(format) <= 80),
  price text not null default '' check (char_length(price) <= 40),
  description text not null default '' check (char_length(description) <= 3000),
  itinerary jsonb not null default '[]'::jsonb
    check (jsonb_typeof(itinerary) = 'array' and jsonb_array_length(itinerary) <= 30),
  image text not null default ''
    check (image = '' or image ~ '^(images/[A-Za-z0-9._-]+|https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/tour-images/[A-Za-z0-9._-]+)$'),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Цена тарифа «Премиум» (для баз, созданных раньше, см. также supabase-premium.sql).
alter table public.tours add column if not exists price_premium text not null default '' check (char_length(price_premium) <= 40);

alter table public.tours enable row level security;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tours_touch_updated_at on public.tours;
create trigger tours_touch_updated_at before update on public.tours
  for each row execute function private.touch_updated_at();

-- Читать публично можно только включённые туры; администраторы видят все.
drop policy if exists "Public can read active tours" on public.tours;
create policy "Public can read active tours"
  on public.tours for select to anon
  using (active);

drop policy if exists "Admins can read all tours" on public.tours;
create policy "Admins can read all tours"
  on public.tours for select to authenticated
  using (active or private.is_site_admin());

drop policy if exists "Admins can update tours" on public.tours;
create policy "Admins can update tours"
  on public.tours for update to authenticated
  using (private.is_site_admin()) with check (private.is_site_admin());

revoke all on public.tours from anon, authenticated;
grant select on public.tours to anon, authenticated;
grant update on public.tours to authenticated;

-- Хранилище для фото, загруженных из админки (публичное чтение, запись только админам).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour-images', 'tour-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 5242880,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- Повторно выдаём право на проверку администратора.
grant usage on schema private to authenticated;
grant execute on function private.is_site_admin() to authenticated;

drop policy if exists "Admins upload tour images" on storage.objects;
create policy "Admins upload tour images"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'tour-images' and private.is_site_admin());

drop policy if exists "Admins delete tour images" on storage.objects;
create policy "Admins delete tour images"
  on storage.objects for delete to authenticated
  using (bucket_id = 'tour-images' and private.is_site_admin());

-- Начальные данные (как на сайте сейчас).
insert into public.tours (id, sort, section, title, subtitle, days, format, price, description, itinerary, image, active)
select r.id, r.sort, r.section, r.title, r.subtitle, r.days, r.format, r.price, r.description, r.itinerary, r.image, r.active
from jsonb_to_recordset($json$[{"id": "3days", "sort": 10, "section": "group", "title": "Незабываемые 3 дня в Мангыстау", "subtitle": "Бозжыра, Устюрт и триумф пустыни", "days": "3 дня", "format": "Небольшая группа", "price": "$549", "description": "Комфортный маршрут для тех, кто хочет увидеть главные виды Западного Казахстана за три дня. Мы выезжаем из Актау, посещаем Бозжиру, Тузбайр, плато Устюрт и живые точки дикой природы.", "itinerary": [["День 1", "Актау — Бозжира — смотровые точки — ночёвка у плато."], ["День 2", "Восход на плато — Тузбайр — лагерь под звёздным небом."], ["День 3", "Утренний обзор — местные достопримечательности — возвращение в Актау."]], "image": "images/bozhira-tent.jpg", "active": true}, {"id": "4days", "sort": 20, "section": "group", "title": "10 достопримечательностей Мангыстау — 4 дня", "subtitle": "Самые яркие точки региона", "days": "4 дня", "format": "Небольшая группа", "price": "$778", "description": "Маршрут объединяет Бозжиру, Торыщ, Шеркалу и ключевые природные локации. Тёмное небо, песчаные дюны и многовековая история будут сопровождать вас в течение всей поездки.", "itinerary": [["День 1", "Актау — Кызылкуп — лагерь."], ["День 2", "Бозжира и плато Устюрт."], ["День 3", "Торыш — долина шаров — Шеркала."], ["День 4", "Бокты — пустынные пейзажи — Актау."]], "image": "images/jeep-canyon.jpg", "active": true}, {"id": "5days", "sort": 30, "section": "group", "title": "Через высохший океан Тетис — 5 дней", "subtitle": "Древние моря и каньоны Мангыстау", "days": "5 дней", "format": "Небольшая группа", "price": "$969", "description": "Пять неспешных дней среди каньонов, моря сухих солончаков и скалистых плато. Маршрут включает Бозжиру, Тузбайр, Торыщ и другие знаковые места.", "itinerary": [["День 1", "Актау — Тузбайр."], ["День 2", "Бозжира и Устюрт."], ["День 3", "Карынжарык и каньоны."], ["День 4", "Торыш — Шеркала."], ["День 5", "Бокты — Триумф пустыни — Актау."]], "image": "images/jeep-viewpoint.jpg", "active": true}, {"id": "6days", "sort": 40, "section": "group", "title": "Полный тур по Мангыстау — 6 дней", "subtitle": "Знаковые ландшафты за шесть дней", "days": "6 дней", "format": "Небольшая группа", "price": "$1,160", "description": "Шестидневный маршрут по плато, каньонам и природным достопримечательностям Мангыстау. Состав услуг и расписание подтверждаются перед бронированием.", "itinerary": [["День 1", "Встреча в Актау и выезд по маршруту."], ["День 2", "Кызылкуп и природные ландшафты региона."], ["День 3", "Бозжира и смотровые точки плато."], ["День 4", "Устюрт и солончак Тузбайр."], ["День 5", "Торыш, Шеркала и окрестности."], ["День 6", "Возвращение в Актау."]], "image": "images/jeep-mountain.jpg", "active": true}, {"id": "7days", "sort": 50, "section": "group", "title": "Откройте весь Мангыстау — 7 дней", "subtitle": "Самая широкая экспедиция по региону", "days": "7 дней", "format": "Небольшая группа", "price": "$1,351", "description": "Полная версия поездки по Мангыстау для тех, кто хочет увидеть удалённые плато, древние моря, пещеры и берега Каспия.", "itinerary": [["День 1", "Встреча в Актау и выезд на север."], ["День 2", "Бозжира и Сауэрд-Кап."], ["День 3", "Устюрт и Карынжарык."], ["День 4", "Тузбайр и каньоны."], ["День 5", "Торыш и Шеркала."], ["День 6", "Бокты и дикий побережье."], ["День 7", "Возвращение в Актау."]], "image": "images/bozhira-rocks.jpg", "active": true}, {"id": "8days", "sort": 60, "section": "group", "title": "Мистическая экспедиция Карынжарык — 8 дней", "subtitle": "Глубокое путешествие по плато", "days": "8 дней", "format": "Небольшая группа", "price": "$1,596", "description": "Долгий маршрут через самые необычные ландшафты Мангыстау с двумя активными днями у Карынжарыка, Бозжиры и Тузбайра.", "itinerary": [["День 1", "Актау — вводный маршрут."], ["День 2", "Бозжира и плато."], ["День 3", "Тузбайр и соляные гряды."], ["День 4", "Карынжарык."], ["День 5", "Торыш и долина шаров."], ["День 6", "Шеркала и Бокты."], ["День 7", "Каспийское побережье."], ["День 8", "Возвращение в Актау."]], "image": "images/cave-4.jpg", "active": true}, {"id": "1day-bozhira", "sort": 70, "section": "private", "title": "Однодневная поездка в Бозжыра", "subtitle": "", "days": "1 день", "format": "Индивидуальный тур", "price": "$85", "description": "Ландшафты Бозжира с индивидуальной организацией и гибким маршрутом.", "itinerary": [], "image": "images/bozhira-rocks.jpg", "active": true}, {"id": "2days-parks", "sort": 80, "section": "private", "title": "Два национальных парка за 2 дня", "subtitle": "", "days": "2 дня", "format": "Индивидуальный тур", "price": "$185", "description": "Бозжира и Тузбайр: индивидуальный маршрут с ночёвкой под звёздами.", "itinerary": [], "image": "images/jeep-canyon.jpg", "active": true}, {"id": "private-3days", "sort": 90, "section": "private", "title": "Незабываемые 3 дня в Мангыстау", "subtitle": "Бозжыра, Устюрт и триумф пустыни", "days": "3 дня", "format": "Индивидуальный тур", "price": "$231", "description": "Комфортный маршрут для тех, кто хочет увидеть главные виды Западного Казахстана за три дня. Мы выезжаем из Актау, посещаем Бозжиру, Тузбайр, плато Устюрт и живые точки дикой природы.", "itinerary": [["День 1", "Актау — Бозжира — смотровые точки — ночёвка у плато."], ["День 2", "Восход на плато — Тузбайр — лагерь под звёздным небом."], ["День 3", "Утренний обзор — местные достопримечательности — возвращение в Актау."]], "image": "images/bozhira-tent.jpg", "active": true}, {"id": "private-8days", "sort": 100, "section": "private", "title": "Мистическая экспедиция — 8 дней", "subtitle": "Глубокое путешествие по плато", "days": "8 дней", "format": "Индивидуальный тур", "price": "On request", "description": "Долгий маршрут через самые необычные ландшафты Мангыстау с двумя активными днями у Карынжарыка, Бозжиры и Тузбайра.", "itinerary": [["День 1", "Актау — вводный маршрут."], ["День 2", "Бозжира и плато."], ["День 3", "Тузбайр и соляные гряды."], ["День 4", "Карынжарык."], ["День 5", "Торыш и долина шаров."], ["День 6", "Шеркала и Бокты."], ["День 7", "Каспийское побережье."], ["День 8", "Возвращение в Актау."]], "image": "images/cave-5.jpg", "active": true}, {"id": "10days-photo", "sort": 110, "section": "private", "title": "10-дневное расширенное приключение: Горизонты Мангыстау", "subtitle": "Путешествие для рассветов и закатов", "days": "10 дней", "format": "Индивидуальный фототур", "price": "$2,262", "description": "Размеренный маршрут для фотографов и ценителей природы. Мы выделяем больше времени на главные локации и ночную съёмку под Млечным Путём.", "itinerary": [["День 1–2", "Актау, побережье и база у Бозжиры."], ["День 3–4", "Рассветы и закаты на Устюртском плато."], ["День 5–6", "Тузбайр и карстовые долины."], ["День 7–8", "Торыш, Шеркала и Бокты."], ["День 9–10", "Карынжарык, Триумф пустыни и Актау."]], "image": "images/salt-lake-reflection.jpg", "active": true}, {"id": "private-14days", "sort": 120, "section": "private", "title": "Пленительная Мангыстау — 14 дней", "subtitle": "", "days": "14 дней", "format": "Индивидуальный тур", "price": "$2,333", "description": "Самый полный фотомаршрут: 13 ночей, рассветы и закаты у ключевых локаций.", "itinerary": [], "image": "images/jeep-mountain.jpg", "active": true}, {"id": "photo-8days", "sort": 130, "section": "photo", "title": "Фотопутешествие по Мангыстау — 8 дней", "subtitle": "", "days": "8 дней", "format": "Фотоэкспедиция", "price": "для фото", "description": "Бозжира, Тузбайр и долины плато в лучшие часы для съёмки.", "itinerary": [], "image": "images/salt-lake-reflection.jpg", "active": true}, {"id": "photo-14days", "sort": 140, "section": "photo", "title": "Большая фотоэкспедиция — 14 дней", "subtitle": "", "days": "14 дней", "format": "Фотоэкспедиция", "price": "гибкие", "description": "Неспешный маршрут для тех, кто хочет увидеть и снять больше.", "itinerary": [], "image": "images/guide-window.jpg", "active": true}]$json$::jsonb) as r(
  id text, sort int, section text, title text, subtitle text, days text, format text,
  price text, description text, itinerary jsonb, image text, active boolean)
on conflict (id) do nothing;
