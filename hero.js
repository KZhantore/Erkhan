// Главное фото на главной: берётся из Supabase (таблица site_settings, меняется в админке).
// Пока ответа нет — показывается прошлое сохранённое фото или стандартное из images/.
(() => {
  const hero = document.querySelector(".home .hero");
  const cfg = window.THE_ROAD_SUPABASE || {};
  if (!hero) return;
  const OK = /^(images\/[\w.-]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/tour-images\/[\w.-]+)$/i;
  const KEY = "the-road-hero";

  function apply(settings) {
    const wide = OK.test(settings.hero || "") ? settings.hero : "";
    const tall = OK.test(settings.hero_mobile || "") ? settings.hero_mobile : "";
    hero.style.removeProperty("--hero-img");
    hero.style.removeProperty("--hero-img-mobile");
    if (wide) hero.style.setProperty("--hero-img", `url("${wide}")`);
    if (tall || wide) hero.style.setProperty("--hero-img-mobile", `url("${tall || wide}")`);
  }

  try { apply(JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* нет кэша */ }
  if (!cfg.url || !cfg.publishableKey || typeof fetch !== "function") return;
  fetch(`${cfg.url}/rest/v1/site_settings?select=id,image`, {
    headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` }
  })
    .then((response) => (response.ok ? response.json() : Promise.reject(new Error("no settings"))))
    .then((rows) => {
      const settings = Object.fromEntries(rows.map((row) => [row.id, row.image]));
      localStorage.setItem(KEY, JSON.stringify(settings));
      apply(settings);
    })
    .catch(() => {});
})();
