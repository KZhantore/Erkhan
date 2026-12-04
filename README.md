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
