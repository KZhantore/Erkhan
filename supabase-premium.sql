-- THE ROAD: второй тариф «Премиум» (отдельная цена для каждого тура).
-- Выполнить ОДИН РАЗ в Supabase → SQL Editor. Повторный запуск безопасен, данные не стираются.
-- После этого в админке у каждого тура появится поле «Цена Премиум».
alter table public.tours
  add column if not exists price_premium text not null default ''
  check (char_length(price_premium) <= 40);
