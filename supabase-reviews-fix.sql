-- Исправление: на сайте не показывались опубликованные отзывы
-- (ошибка «permission denied for function is_site_admin»).
-- Запустите в Supabase → SQL Editor: вставьте ВЕСЬ файл и нажмите Run.
-- Повторный запуск безопасен.

-- 1. Удаляем все правила чтения отзывов, какие бы ни были созданы раньше.
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'reviews' and cmd = 'SELECT'
  loop
    execute format('drop policy %I on public.reviews', p.policyname);
  end loop;
end $$;

-- 2. Посетители видят только опубликованные; администраторы — все.
create policy "Public can read published reviews"
  on public.reviews for select to anon
  using (status = 'published');

create policy "Admins can read all reviews"
  on public.reviews for select to authenticated
  using (status = 'published' or private.is_site_admin());

-- 3. Проверка администратора безопасна для посетителей (для них всегда false),
--    поэтому разрешаем её вызывать — на случай других правил, которые её используют.
grant usage on schema private to anon, authenticated;
grant execute on function private.is_site_admin() to anon, authenticated;

-- 4. Что получилось (должно быть две строки SELECT, у anon — только status = 'published'):
select policyname, roles, cmd, qual from pg_policies
where schemaname = 'public' and tablename = 'reviews'
order by cmd, policyname;
