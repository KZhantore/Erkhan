# THE ROAD

Мангыстаудағы джип-турлар, жеке турлар, фотоэкспедициялар және сапар локациялары туралы статикалық сайт.

## Қажетті құралдар

- Қазіргі браузер: Chrome, Safari немесе Firefox
- Локалды сервер үшін Python 3
- Немесе Visual Studio Code пен Live Server кеңейтімі

## Жобаны GitHub-тен жүктеу

```bash
git clone https://github.com/KZhantore/Erkhan.git
cd Erkhan
```

## Python серверімен іске қосу

macOS немесе Linux:

```bash
python3 -m http.server 4173
```

Windows PowerShell:

```powershell
python -m http.server 4173
```

Содан кейін браузерде ашыңыз:

```text
http://localhost:4173
```

## Visual Studio Code арқылы іске қосу

1. VS Code-тан жобаның қалтасымен ашыңыз.
2. **Live Server** кеңейтімін орнатыңыз.
3. `index.html` файлын ашыңыз.
4. Төменгі жағындағы **Go Live** батырмасын басыңыз.

## Негізгі парақтар

- `index.html` — басты бет
- `tours.html` — турлар тізімі
- `tour-detail.html?id=3days` — турдың толық беті
- `about.html` — «Біз туралы»
- `attractions.html` — көрікті жерлер
- `rentals.html` — жалға алу
- `faq.html` — жиі қойылатын сұрақтар
- `contact.html` — байланыс
- `policy.html` — шарттар мен құпиялылық
- `admin.html` — өтінімдер панелі (Supabase)

## Дизайн және анимация

`motion.css` және `motion.js` — қосымша қабат: hero-анимация, sticky-хедер, scroll-прогресс, карточкалардың пайда болуы. `prefers-reduced-motion` ескеріледі.

## Өзгерістерді GitHub-қа жіберу

```bash
git add .
git commit -m "Update website"
git push
```

## GitHub Pages

Сайт мына сілтемемен ашық:

```text
https://kzhantore.github.io/Erkhan/
```

## Заявки и Supabase

Для общей панели заявок подготовлена схема Supabase (Postgres + Auth + Row Level Security):

1. В текущем Supabase-проекте выполните SQL из `supabase-schema.sql` в SQL Editor (интеграция сайта уже настроена на его URL и publishable key в `supabase-config.js`).
2. В Auth создайте учётную запись администратора с надёжным паролем. Публичную регистрацию не включайте.
3. Добавьте UUID учётной записи в `public.admin_users` через SQL Editor:

   ```sql
   insert into public.admin_users (user_id)
   values ('UUID_АДМИНИСТРАТОРА');
   ```

4. Публичный ключ можно использовать в браузере; service-role key и пароль БД нельзя помещать в сайт.
5. Откройте `admin.html` и войдите с этой учётной записью. Новые обращения с `contact.html` будут сохраняться в таблицу `inquiries`.

Чтение, изменение и удаление заявок разрешено только учётным записям с UUID в `admin_users`.
