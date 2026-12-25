// Проверка переводов: каждый ключ из HTML и JS должен быть во всех языках.
// Запуск: node check-translations.js
const fs = require("fs");
const vm = require("vm");
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(__dirname + "/translations.js", "utf8"), sandbox);
vm.runInNewContext(fs.readFileSync(__dirname + "/tours-i18n.js", "utf8"), sandbox);
const T = sandbox.window.TRANSLATIONS;
const langs = Object.keys(T);

const used = new Set();
for (const file of fs.readdirSync(__dirname).filter((f) => /\.(html|js)$/.test(f) && !/^(translations|tours-i18n|check-translations|admin-app)\.js$/.test(f) && f !== "admin.html")) {
  const src = fs.readFileSync(__dirname + "/" + file, "utf8");
  for (const m of src.matchAll(/data-i18n(?:-placeholder|-aria-label|-alt)?="([^"]+)"/g)) used.add(m[1]);
  if (file.endsWith(".js")) for (const m of src.matchAll(/"([a-z0-9_]+)"/g)) if (m[1] in T.ru) used.add(m[1]);
}

let problems = 0;
for (const lang of langs) {
  const missing = [...used].filter((k) => !(k in T[lang]));
  if (missing.length) { problems += missing.length; console.log(`${lang}: нет ключей (${missing.length}): ${missing.join(", ")}`); }
}
const extra = Object.keys(T.ru).filter((k) => !used.has(k));
if (extra.length) console.log(`Не используются на страницах (${extra.length}): ${extra.join(", ")}`);
for (const lang of langs.filter((l) => l !== "ru")) {
  const diff = Object.keys(T.ru).filter((k) => !(k in T[lang]));
  if (diff.length) { problems += diff.length; console.log(`${lang}: отстаёт от ru: ${diff.join(", ")}`); }
}

const tourIds = new Set();
for (const file of ["index.html", "tours.html"]) for (const m of fs.readFileSync(__dirname + "/" + file, "utf8").matchAll(/data-tour-id="([^"]+)"/g)) tourIds.add(m[1]);
for (const lang of Object.keys(sandbox.window.TOUR_I18N)) {
  const missing = [...tourIds].filter((id) => !sandbox.window.TOUR_I18N[lang][id]);
  if (missing.length) { problems += missing.length; console.log(`tours-i18n ${lang}: нет туров: ${missing.join(", ")}`); }
}

console.log(problems ? `Проблем: ${problems}` : `Все ${used.size} ключей переведены на ${langs.join(", ")}; туры: ${tourIds.size} на всех языках.`);
process.exitCode = problems ? 1 : 0;
