-- Ограничение заявок с сайта (защита от спама и случайных повторов).
-- Запустите один раз в Supabase → SQL Editor. Повторный запуск безопасен.
--
-- Правила (меняются в константах ниже):
--   • с одного email / телефона — 1 заявка за 24 часа;
--   • с одного IP-адреса — не больше 5 заявок за час;
--   • со всего сайта — не больше 60 заявок за час (на случай атаки ботов).
-- IP не хранится в открытом виде: только хэш, и только сутки.
-- При превышении база отвечает ошибкой HTTP 429, а сайт показывает посетителю понятное сообщение.

create schema if not exists private;

create table if not exists private.inquiry_hits (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists inquiry_hits_ip_time on private.inquiry_hits (ip_hash, created_at);
create index if not exists inquiries_created_at on public.inquiries (created_at);
revoke all on private.inquiry_hits from anon, authenticated;

-- Email/телефон в одном виде: нижний регистр, без пробелов, скобок и дефисов.
create or replace function private.normalize_contact(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(coalesce(value, '')), '[\s()\-.+]', '', 'g');
$$;

create or replace function private.limit_inquiries()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  per_contact_day constant int := 1;
  per_ip_hour     constant int := 5;
  site_hour       constant int := 60;
  contact_key text := private.normalize_contact(new.contact);
  headers json := nullif(current_setting('request.headers', true), '')::json;
  ip text := trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'x-real-ip', ''), ',', 1));
  ip_key text;
begin
  if (select count(*) from public.inquiries where created_at > now() - interval '1 hour') >= site_hour then
    raise exception 'site_limit' using errcode = 'PT429', hint = 'Too many inquiries on the site right now';
  end if;

  if (select count(*) from public.inquiries
      where created_at > now() - interval '24 hours'
        and private.normalize_contact(contact) = contact_key) >= per_contact_day then
    raise exception 'contact_limit' using errcode = 'PT429', hint = 'This contact already sent inquiries today';
  end if;

  if ip <> '' then
    ip_key := md5(ip || ':the-road');
    delete from private.inquiry_hits where created_at < now() - interval '24 hours';
    if (select count(*) from private.inquiry_hits
        where ip_hash = ip_key and created_at > now() - interval '1 hour') >= per_ip_hour then
      raise exception 'ip_limit' using errcode = 'PT429', hint = 'Too many inquiries from this address';
    end if;
    insert into private.inquiry_hits (ip_hash) values (ip_key);
  end if;

  return new;
end;
$$;

drop trigger if exists limit_inquiries on public.inquiries;
create trigger limit_inquiries
  before insert on public.inquiries
  for each row execute function private.limit_inquiries();

-- Проверка, что ограничение установлено (должна вернуться одна строка limit_inquiries):
-- select tgname from pg_trigger where tgname = 'limit_inquiries';
