// Подгружает цены, фото и описания туров из Supabase (таблица tours).
// Если база недоступна, показываются сохранённая копия в браузере или tours-data.js.
// Тексты страницы тура на других языках берутся из tours-i18n.js.
// Два тарифа: price (Базовый) и price_premium (Премиум, пусто = «по запросу»).
(function () {
  const cfg = window.THE_ROAD_SUPABASE || {};
  const CACHE_KEY = "the-road-tours-v1";
  const SITE = "https://kzhantore.github.io/Erkhan/";
  const IMAGE_OK = /^(images\/[\w.-]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/tour-images\/[\w.-]+)$/i;
  const POSITIONS = { "bozhira-tent.jpg": "center 40%", "jeep-canyon.jpg": "center 58%", "jeep-viewpoint.jpg": "center 42%", "guide-window.jpg": "center 70%" };
  const i18n = window.ROAD_I18N || { t: (k, f) => f || k, lang: () => "ru" };
  const t = (key) => i18n.t(key);

  let rows = [];
  let settled = false; // ответ сервера получен (или запрос не удался)

  function readCache() { try { const v = JSON.parse(localStorage.getItem(CACHE_KEY)); return Array.isArray(v) && v.length ? v : null; } catch { return null; } }
  function writeCache(data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch {} }

  const hasPrice = (price) => /\d/.test(price || "");
  const priceText = (price) => (hasPrice(price) ? price : t("price_on_request"));

  // Строка тарифа в карточке: «Базовый от $549 / человек» или «Премиум по запросу».
  function tier(name, price, premium) {
    const line = document.createElement("div");
    line.className = premium ? "price-tier price-tier-premium" : "price-tier";
    const label = document.createElement("small");
    label.className = "tier-name";
    label.textContent = hasPrice(price) ? `${name} · ${t("from")}` : name;
    const value = document.createElement("strong");
    value.className = premium ? "tour-price-premium" : "tour-price";
    value.textContent = priceText(price);
    line.append(label, value);
    if (hasPrice(price)) {
      const per = document.createElement("small");
      per.textContent = t("person");
      line.append(per);
    }
    return line;
  }

  function setBackground(el, url) {
    if (!el || !IMAGE_OK.test(url || "")) return;
    el.style.backgroundImage = `url("${url}")`;
    el.style.backgroundPosition = POSITIONS[url.split("/").pop()] || "center";
  }

  // Русский текст из базы, переведённый текст из tours-i18n.js для остальных языков.
  function localized(row) {
    const tr = window.TOUR_I18N?.[i18n.lang()]?.[row.id];
    return tr ? { ...row, ...tr } : row;
  }

  function applyCards(byId) {
    document.querySelectorAll(".tour-card[data-tour-id]").forEach((card) => {
      const row = byId.get(card.dataset.tourId);
      if (!row) { if (settled) card.hidden = true; return; }
      card.hidden = false;
      const box = card.querySelector(".tour-footer > div");
      if (box) box.replaceChildren(tier(t("tier_basic"), row.price), tier(t("tier_premium"), row.price_premium, true));
      const link = card.querySelector(".tour-footer a");
      if (link) link.href = `tour-detail.html?id=${encodeURIComponent(row.id)}`;
      setBackground(card.querySelector(".tour-image"), row.image);
    });
  }

  function setMeta(selector, attr, value) {
    let el = document.head.querySelector(selector);
    if (!el) {
      el = document.createElement(selector.startsWith("link") ? "link" : "meta");
      const m = selector.match(/\[(\w+(?::\w+)?)="([^"]+)"\]/);
      if (m) el.setAttribute(m[1], m[2]);
      document.head.append(el);
    }
    el.setAttribute(attr, value);
  }

  function applyDetail(byId) {
    const titleEl = document.querySelector("#detail-title");
    if (!titleEl) return;
    const id = new URLSearchParams(location.search).get("id");
    const page = document.querySelector("#detail-page");
    const set = (sel, text) => { const el = document.querySelector(sel); if (el) el.textContent = text || ""; };
    const found = id ? byId.get(id) : null;

    if (!found) {
      if (id && !settled) { // ждём ответ базы
        page.dataset.state = "loading";
        set("#detail-title", t("detail_loading"));
        set("#detail-breadcrumb", "");
        return;
      }
      page.dataset.state = "missing";
      document.title = `${t("tour_not_found")} — THE ROAD`;
      set("#detail-title", t("tour_not_found"));
      set("#detail-breadcrumb", t("tour_not_found"));
      set("#detail-missing-text", t("tour_not_found_text"));
      setMeta('meta[name="robots"]', "content", "noindex");
      return;
    }

    const row = localized(found);
    page.dataset.state = "ready";
    document.head.querySelector('meta[name="robots"]')?.remove();
    document.title = `${row.title} — THE ROAD`;
    set("#detail-title", row.title);
    set("#detail-breadcrumb", row.title);
    set("#detail-days", row.days);
    set("#detail-format", row.format);
    set("#detail-subtitle", row.subtitle);
    set("#detail-description", row.description);
    set("#detail-price", priceText(found.price));
    set("#detail-price-premium", priceText(found.price_premium));
    document.querySelector("#detail-days").hidden = !row.days;
    document.querySelector("#detail-format").hidden = !row.format;
    document.querySelector("#detail-subtitle").hidden = !row.subtitle;
    const notes = document.querySelectorAll(".detail-price-note");
    if (notes[0]) notes[0].hidden = !hasPrice(found.price);
    if (notes[1]) notes[1].hidden = !hasPrice(found.price_premium);
    setBackground(document.querySelector("#detail-hero"), found.image);

    const request = document.querySelector("#detail-request");
    if (request) request.href = `contact.html?tour=${encodeURIComponent(found.id)}&package=basic`;
    const requestPremium = document.querySelector("#detail-request-premium");
    if (requestPremium) requestPremium.href = `contact.html?tour=${encodeURIComponent(found.id)}&package=premium`;

    const list = document.querySelector("#detail-itinerary");
    const days = Array.isArray(row.itinerary) ? row.itinerary : [];
    list.replaceChildren(...days.map((item) => {
      const li = document.createElement("li");
      const strong = document.createElement("strong");
      const span = document.createElement("span");
      strong.textContent = String(item[0] ?? "");
      span.textContent = String(item[1] ?? "");
      li.append(strong, span);
      return li;
    }));
    list.hidden = !days.length;
    document.querySelector("#detail-itinerary-title").hidden = !days.length;

    // SEO: у каждого тура свой адрес и описание.
    const url = `${SITE}tour-detail.html?id=${encodeURIComponent(found.id)}`;
    const summary = (row.description || row.subtitle || "").slice(0, 160);
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[property="og:title"]', "content", document.title);
    if (summary) {
      setMeta('meta[name="description"]', "content", summary);
      setMeta('meta[property="og:description"]', "content", summary);
    }
  }

  // Список туров в форме заявки (contact.html): название на языке сайта, в заявку уходит русское.
  function applyTourSelect() {
    const select = document.querySelector("#form-tour");
    if (!select) return;
    const keep = select.dataset.want || select.value;
    select.querySelectorAll("option[data-tour]").forEach((option) => option.remove());
    select.querySelectorAll("optgroup[data-section]").forEach((group) => {
      rows.filter((row) => row.section === group.dataset.section).forEach((row) => {
        const option = document.createElement("option");
        const view = localized(row);
        option.value = row.id;
        option.dataset.tour = "";
        option.dataset.ru = `${row.title}${row.days ? ` (${row.days})` : ""}`;
        const days = parseInt(row.days, 10);
        if (days > 0) option.dataset.days = days;
        option.textContent = view.days ? `${view.title} · ${view.days}` : view.title;
        group.append(option);
      });
    });
    if ([...select.options].some((option) => option.value === keep)) {
      select.value = keep;
      if (settled) delete select.dataset.want;
    }
    document.dispatchEvent(new CustomEvent("the-road-tours-ready"));
  }

  function render() {
    const byId = new Map(rows.map((row) => [row.id, row]));
    applyCards(byId);
    applyDetail(byId);
    applyTourSelect();
  }

  rows = readCache() || window.TOURS_FALLBACK || [];
  const canFetch = Boolean(cfg.url && cfg.publishableKey && typeof fetch === "function");
  if (!canFetch) settled = true;
  render();
  document.addEventListener("the-road-language-change", render);

  if (canFetch) {
    fetch(`${cfg.url}/rest/v1/tours?select=*&order=sort.asc`, {
      headers: { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` }
    })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("tours unavailable"))))
      .then((data) => {
        // Пустой ответ = таблица ещё не создана или не заполнена: оставляем текущие данные.
        if (Array.isArray(data) && data.length) { rows = data; writeCache(data); }
      })
      .catch(() => {})
      .finally(() => { settled = true; render(); });
  }
})();
