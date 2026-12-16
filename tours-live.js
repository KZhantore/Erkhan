// Подгружает цены, фото и описания туров из Supabase (таблица tours).
// Если база недоступна, показываются сохранённая копия в браузере или tours-data.js.
(function () {
  const cfg = window.THE_ROAD_SUPABASE || {};
  const CACHE_KEY = "the-road-tours-v1";
  const IMAGE_OK = /^(images\/[\w.-]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/tour-images\/[\w.-]+)$/i;
  const POSITIONS = { "bozhira-tent.jpg": "center 40%", "jeep-canyon.jpg": "center 58%", "jeep-viewpoint.jpg": "center 42%", "guide-window.jpg": "center 70%" };

  function readCache() { try { const v = JSON.parse(localStorage.getItem(CACHE_KEY)); return Array.isArray(v) && v.length ? v : null; } catch { return null; } }
  function writeCache(rows) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(rows)); } catch {} }

  function backgroundFor(url) {
    const file = url.split("/").pop();
    return { image: `url("${url}")`, position: POSITIONS[file] || "center" };
  }

  function applyCards(byId) {
    document.querySelectorAll(".tour-card[data-tour-id]").forEach((card) => {
      const row = byId.get(card.dataset.tourId);
      card.hidden = !row;
      if (!row) return;
      const price = card.querySelector(".tour-footer strong");
      if (price && row.price) price.textContent = row.price;
      const link = card.querySelector(".tour-footer a");
      if (link) link.href = `tour-detail.html?id=${encodeURIComponent(row.id)}`;
      const photo = card.querySelector(".tour-image");
      if (photo && IMAGE_OK.test(row.image || "")) {
        const bg = backgroundFor(row.image);
        photo.style.backgroundImage = bg.image;
        photo.style.backgroundPosition = bg.position;
      }
    });
  }

  function applyDetail(byId, fromServer) {
    const titleEl = document.querySelector("#detail-title");
    if (!titleEl) return;
    const id = new URLSearchParams(location.search).get("id");
    if (!id) return;
    const row = byId.get(id);
    if (!row) {
      if (fromServer) {
        titleEl.textContent = "Тур не найден";
        document.querySelector("#detail-breadcrumb").textContent = "Тур не найден";
        document.querySelector("#detail-description").textContent = "Возможно, этот тур сейчас недоступен. Посмотрите другие маршруты на странице «Туры».";
      }
      return;
    }
    document.title = `${row.title} — THE ROAD`;
    const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text || ""; };
    set("#detail-title", row.title);
    set("#detail-breadcrumb", row.title);
    set("#detail-days", row.days);
    set("#detail-format", row.format);
    set("#detail-subtitle", row.subtitle);
    set("#detail-description", row.description);
    set("#detail-price", row.price);
    const subtitle = document.querySelector("#detail-subtitle");
    if (subtitle) subtitle.hidden = !row.subtitle;
    const note = document.querySelector("#detail-price-note");
    if (note) note.hidden = !/\d/.test(row.price || "");
    const hero = document.querySelector("#detail-hero");
    if (hero && IMAGE_OK.test(row.image || "")) {
      const bg = backgroundFor(row.image);
      hero.style.backgroundImage = bg.image;
      hero.style.backgroundPosition = bg.position;
    }
    const list = document.querySelector("#detail-itinerary");
    if (list) {
      list.replaceChildren();
      const days = Array.isArray(row.itinerary) ? row.itinerary : [];
      days.forEach((item) => {
        const li = document.createElement("li");
        const strong = document.createElement("strong");
        const span = document.createElement("span");
        strong.textContent = String(item[0] ?? "");
        span.textContent = String(item[1] ?? "");
        li.append(strong, span);
        list.append(li);
      });
      const heading = list.previousElementSibling;
      if (heading && heading.tagName === "H3") heading.hidden = !days.length;
      list.hidden = !days.length;
    }
  }

  function apply(rows, fromServer) {
    const byId = new Map(rows.map((row) => [row.id, row]));
    applyCards(byId);
    applyDetail(byId, fromServer);
  }

  const first = readCache() || window.TOURS_FALLBACK || [];
  if (first.length) apply(first, false);

  if (cfg.url && cfg.publishableKey && typeof fetch === "function") {
    fetch(`${cfg.url}/rest/v1/tours?select=*&order=sort.asc`, {
      headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` }
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("tours unavailable"))))
      .then((rows) => {
        // Пустой ответ = таблица ещё не создана или не заполнена: оставляем текущий вид.
        if (!Array.isArray(rows) || !rows.length) return;
        writeCache(rows);
        apply(rows, true);
      })
      .catch(() => {});
  }
})();
