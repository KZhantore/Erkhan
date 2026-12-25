-- Двухэтапная проверка на стороне базы.
-- Запустите один раз в Supabase → SQL Editor (можно и до, и после включения 2FA в админке).
--
-- Что меняется: если у администратора включена двухэтапная проверка, база пускает его
-- к заявкам и турам только после ввода кода (уровень входа aal2). Без этого злоумышленник
-- с украденным паролем мог бы обойти страницу входа и обратиться к базе напрямую.
-- Администраторы без 2FA входят как раньше, поэтому запуск никого не заблокирует.

create or replace function private.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a where a.user_id = (select auth.uid())
  )
  and (
    coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    or not exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select auth.uid()) and f.status = 'verified'
    )
  );
$$;
