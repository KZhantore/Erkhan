const translations = window.TRANSLATIONS;
const LANGS = ["ru", "kk", "en", "tr", "de", "ko", "zh"];
const HTML_LANG = { ru: "ru", kk: "kk", en: "en", tr: "tr", de: "de", ko: "ko", zh: "zh-Hans" };
let currentLang = "ru";

// Перевод по ключу: текущий язык → русский → запасной текст.
function t(key, fallback = "") {
  return translations[currentLang]?.[key] ?? translations.ru?.[key] ?? fallback;
}
window.ROAD_I18N = { t, lang: () => currentLang };

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");

function translateAttribute(selector, dataKey, apply) {
  document.querySelectorAll(selector).forEach((element) => {
    const value = translations[currentLang]?.[element.dataset[dataKey]] ?? translations.ru?.[element.dataset[dataKey]];
    if (value != null) apply(element, value);
  });
}

function setLanguage(lang) {
  if (!LANGS.includes(lang) || !Object.hasOwn(translations, lang)) lang = "ru";
  currentLang = lang;
  document.documentElement.lang = HTML_LANG[lang];
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (!Object.hasOwn(element.dataset, "i18nOriginal")) element.dataset.i18nOriginal = element.innerHTML;
    element.innerHTML = translations[lang][key] ?? translations.ru[key] ?? element.dataset.i18nOriginal;
  });
  translateAttribute("[data-i18n-placeholder]", "i18nPlaceholder", (el, v) => { el.placeholder = v; });
  translateAttribute("[data-i18n-aria-label]", "i18nAriaLabel", (el, v) => { el.setAttribute("aria-label", v); });
  translateAttribute("[data-i18n-alt]", "i18nAlt", (el, v) => { el.alt = v; });
  translateAttribute("[data-i18n-label]", "i18nLabel", (el, v) => { el.label = v; });
  document.querySelectorAll(".lang-select").forEach((select) => { select.value = lang; });
  if (menuToggle && navLinks) {
    menuToggle.setAttribute("aria-label", t(navLinks.classList.contains("open") ? "menu_close" : "menu_open"));
  }
  document.dispatchEvent(new CustomEvent("the-road-language-change", { detail: { lang } }));
  try { localStorage.setItem("the-road-language", lang); } catch {}
}

document.querySelectorAll(".lang-select").forEach((select) => {
  select.addEventListener("change", () => setLanguage(select.value));
});

// ---------- Меню языков с флагами ----------
// Обычный <select> не умеет показывать картинки, поэтому поверх него строим своё меню.
// Сам <select> остаётся в разметке (скрыт) и хранит выбранный язык.
const flagSrc = (lang) => `images/flags/${lang}.svg`;
document.querySelectorAll(".language-switcher").forEach((switcher, index) => {
  const select = switcher.querySelector(".lang-select");
  if (!select) return;
  const listId = `lang-list-${index}`;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "lang-button";
  button.setAttribute("aria-haspopup", "listbox");
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", listId);
  const flag = document.createElement("img");
  flag.className = "lang-flag";
  flag.alt = "";
  flag.width = 21; flag.height = 14;
  const name = document.createElement("span");
  name.className = "lang-name";
  const code = document.createElement("span");
  code.className = "lang-code";
  button.append(flag, name, code);

  const list = document.createElement("ul");
  list.className = "lang-list";
  list.id = listId;
  list.setAttribute("role", "listbox");
  list.hidden = true;
  const items = [...select.options].map((option) => {
    const li = document.createElement("li");
    li.setAttribute("role", "option");
    li.tabIndex = -1;
    li.dataset.lang = option.value;
    li.lang = option.lang || option.value;
    const img = document.createElement("img");
    img.className = "lang-flag"; img.alt = ""; img.width = 21; img.height = 14; img.src = flagSrc(option.value);
    const label = document.createElement("span");
    label.textContent = option.textContent;
    li.append(img, label);
    list.append(li);
    return li;
  });

  const refresh = () => {
    const option = select.selectedOptions[0] || select.options[0];
    flag.src = flagSrc(option.value);
    name.textContent = option.textContent;
    name.lang = option.lang || option.value;
    code.textContent = option.value.toUpperCase();
    button.setAttribute("aria-label", `${select.getAttribute("aria-label") || ""}: ${option.textContent}`);
    items.forEach((li) => li.setAttribute("aria-selected", String(li.dataset.lang === option.value)));
  };
  const open = (focusSelected) => {
    list.hidden = false;
    button.setAttribute("aria-expanded", "true");
    if (focusSelected) (items.find((li) => li.getAttribute("aria-selected") === "true") || items[0]).focus();
  };
  const close = (focusButton) => {
    list.hidden = true;
    button.setAttribute("aria-expanded", "false");
    if (focusButton) button.focus();
  };
  const choose = (li) => {
    select.value = li.dataset.lang;
    select.dispatchEvent(new Event("change"));
    close(true);
  };

  button.addEventListener("click", () => (list.hidden ? open(false) : close(false)));
  button.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) { event.preventDefault(); open(true); }
  });
  list.addEventListener("click", (event) => { const li = event.target.closest("li"); if (li) choose(li); });
  list.addEventListener("keydown", (event) => {
    const i = items.indexOf(document.activeElement);
    if (event.key === "ArrowDown") { event.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (event.key === "ArrowUp") { event.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (event.key === "Home") { event.preventDefault(); items[0].focus(); }
    else if (event.key === "End") { event.preventDefault(); items[items.length - 1].focus(); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (i >= 0) choose(items[i]); }
    else if (event.key === "Escape" || event.key === "Tab") close(event.key === "Escape");
  });
  document.addEventListener("click", (event) => { if (!switcher.contains(event.target)) close(false); });
  document.addEventListener("the-road-language-change", refresh);

  switcher.classList.add("has-flags");
  switcher.append(button, list);
  refresh();
});

// ---------- Форма заявки (contact.html) ----------
// Поля формы складываются в два текста (trip — кратко, message — подробно) на русском,
// чтобы менеджер видел заявку в админке одинаково, на каком бы языке её ни отправили.
const inquiryForm = document.querySelector("#inquiry-form");
if (inquiryForm) {
  const params = new URLSearchParams(location.search);
  const el = inquiryForm.elements;
  const todayIso = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };
  el.date.min = todayIso();
  el.date_end.min = el.date.min;
  // Дата окончания: не раньше начала; для тура с известной длительностью подставляется сама,
  // пока посетитель не поменял её вручную.
  const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const syncEnd = () => {
    el.date_end.min = el.date.value || el.date.min;
    const days = Number(el.tour.selectedOptions[0]?.dataset.days);
    if (el.date_end.value && el.date.value && el.date_end.value < el.date.value) delete el.date_end.dataset.touched;
    if (el.date.value && days > 0 && !el.date_end.dataset.touched) el.date_end.value = addDays(el.date.value, days - 1);
    if (el.date_end.value && el.date.value && el.date_end.value < el.date.value) el.date_end.value = el.date.value;
  };
  el.date.addEventListener("change", syncEnd);
  el.tour.addEventListener("change", syncEnd);
  el.date_end.addEventListener("change", () => { el.date_end.dataset.touched = el.date_end.value ? "1" : ""; });
  document.addEventListener("the-road-tours-ready", syncEnd);
  // Язык общения по умолчанию — язык сайта, пока посетитель не выбрал сам.
  const syncLanguage = () => { if (!el.language.dataset.touched) el.language.value = LANGS.includes(currentLang) ? currentLang : "ru"; };
  el.language.addEventListener("change", () => { el.language.dataset.touched = "1"; });
  document.addEventListener("the-road-language-change", syncLanguage);
  setTimeout(syncLanguage);

  // Подстановка выбора со страницы тура (?tour=id&package=premium) или с главной (?type=&date=&travelers=).
  const tourParam = params.get("tour") || "";
  if (/^[a-z0-9-]{1,40}$/.test(tourParam)) el.tour.dataset.want = tourParam;
  else if (tourParam) el.message.value = tourParam.slice(0, 300);
  const type = params.get("type");
  if (["group", "private", "photo"].includes(type)) el.tour.value = `any-${type}`;
  const pkg = params.get("package");
  if (["basic", "premium"].includes(pkg)) inquiryForm.querySelector(`[name="package"][value="${pkg}"]`).checked = true;
  const date = params.get("date");
  if (/^\d{4}-\d{2}-\d{2}$/.test(date || "") && date >= el.date.min) el.date.value = date;
  const travelers = Number(params.get("travelers"));
  if (travelers >= 1 && travelers <= 30) el.adults.value = travelers;
  const legacyTrip = params.get("trip");
  if (legacyTrip && !el.message.value) el.message.value = legacyTrip.slice(0, 300);

  const ru = (key) => translations.ru?.[key] ?? key;
  const optionRu = (option) => option?.dataset.ru || (option?.dataset.i18n ? ru(option.dataset.i18n) : option?.textContent.trim() || "");

  inquiryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const result = document.querySelector("#inquiry-result");
    const submit = form.querySelector('[type="submit"]');
    const values = Object.fromEntries(new FormData(form).entries());
    const show = (key) => { result.textContent = t(key); };

    // Скрытое поле-ловушка: человек его не видит, а спам-боты заполняют.
    if (values.website) { form.reset(); show("inquiry_sent"); return; }
    if (!form.reportValidity()) return;
    // Защита от двойной отправки: одна заявка в минуту с этого браузера
    // и одна заявка с одного контакта в сутки (главная проверка — в базе, supabase-limits.sql).
    if (Date.now() - Number(localStorage.getItem("the-road-inquiry-sent") || 0) < 60_000) { show("inquiry_limit_wait"); return; }
    const contactKey = String(values.contact || "").toLowerCase().replace(/[\s().+-]/g, "");
    const sentContacts = (() => { try { return JSON.parse(localStorage.getItem("the-road-inquiry-contacts")) || {}; } catch { return {}; } })();
    for (const [key, time] of Object.entries(sentContacts)) if (Date.now() - time > 86_400_000) delete sentContacts[key];
    if (sentContacts[contactKey]) { show("inquiry_limit_contact"); return; }

    const config = window.THE_ROAD_SUPABASE || {};
    if (!config.url || !config.publishableKey) { show("inquiry_not_configured"); return; }
    if (!window.supabase?.createClient) { show("inquiry_library_failed"); return; }

    const tour = optionRu(el.tour.selectedOptions[0]);
    const pack = { basic: ru("tier_basic"), premium: ru("tier_premium") }[values.package] || ru("form_package_unsure");
    const fmt = (iso) => iso.split("-").reverse().join(".");
    const dateText = values.date ? fmt(values.date) + (values.date_end && values.date_end !== values.date ? ` — ${fmt(values.date_end)}` : "") : (values.date_end ? `— ${fmt(values.date_end)}` : "—");
    const flexible = values.flexible ? ` (${ru("form_flexible").toLowerCase()})` : "";
    const adults = Math.max(1, Math.min(30, parseInt(values.adults, 10) || 1));
    const children = Math.max(0, Math.min(20, parseInt(values.children, 10) || 0));
    const method = values.method === "call" ? ru("form_method_call") : values.method;
    const language = el.language.selectedOptions[0]?.textContent || "";
    const clean = (v, n) => String(v || "").trim().slice(0, n);

    const trip = [tour, pack, dateText + flexible, `${ru("form_adults")}: ${adults}, ${ru("form_children")}: ${children}`].join(" · ");
    const details = [
      `${ru("form_tour")}: ${tour}`,
      `${ru("form_package")}: ${pack}`,
      `${ru("form_dates")}: ${dateText}${flexible}`,
      `${ru("form_adults")}: ${adults}`,
      `${ru("form_children")}: ${children}`,
      `${ru("form_method")}: ${method}`,
      `${ru("form_country")}: ${clean(values.country, 80) || "—"}`,
      `${ru("form_lang")}: ${language}`,
      clean(values.message, 3000) && `\n${ru("form_wishes")}:\n${clean(values.message, 3000)}`
    ].filter(Boolean).join("\n");

    // Отдельный анонимный клиент: не подхватывает вход в админку из этого же браузера,
    // поэтому лимиты заявок действуют всегда.
    window.__roadClient ||= window.supabase.createClient(config.url, config.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "the-road-public" }
    });
    submit.disabled = true;
    show("inquiry_sending");
    window.__roadClient.from("inquiries").insert({
      name: clean(values.name, 120),
      contact: clean(values.contact, 200),
      trip: trip.slice(0, 500),
      message: details.slice(0, 5000)
    })
      .then(({ error, status }) => {
        if (error) {
          // Лимит из supabase-limits.sql: HTTP 429.
          const limited = status === 429 || error.code === "PT429";
          show(!limited ? "inquiry_failed" : error.message === "contact_limit" ? "inquiry_limit_contact" : "inquiry_limit_busy");
          return;
        }
        localStorage.setItem("the-road-inquiry-sent", String(Date.now()));
        sentContacts[contactKey] = Date.now();
        localStorage.setItem("the-road-inquiry-contacts", JSON.stringify(sentContacts));
        form.reset();
        delete el.language.dataset.touched;
        delete el.date_end.dataset.touched;
        syncLanguage();
        show("inquiry_sent");
      })
      .catch(() => show("inquiry_offline"))
      .finally(() => { submit.disabled = false; });
  });
}

// ---------- Колонка «Условия» в подвале на всех страницах ----------
const footerGrid = document.querySelector("footer .footer-grid");
if (footerGrid && !footerGrid.querySelector('[data-legal-links]')) {
  const legalColumn = document.createElement("div");
  legalColumn.dataset.legalLinks = "true";
  legalColumn.innerHTML = '<h3 data-i18n="legal_heading">Условия</h3><a href="policy.html#booking" data-i18n="legal_booking">Бронирование</a><a href="policy.html#payment" data-i18n="legal_payment">Оплата и возврат</a><a href="policy.html#terms" data-i18n="legal_trip">Условия поездки</a><a href="policy.html#privacy" data-i18n="legal_privacy">Конфиденциальность</a><a href="policy.html#notice" data-i18n="legal_notice">Юридическое уведомление</a>';
  footerGrid.append(legalColumn);
}

// ---------- Мобильное меню ----------
function closeMenu() {
  if (!navLinks || !menuToggle) return;
  navLinks.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", t("menu_open"));
}
if (menuToggle && navLinks) {
  menuToggle.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    menuToggle.setAttribute("aria-expanded", String(open));
    menuToggle.setAttribute("aria-label", t(open ? "menu_close" : "menu_open"));
  });
  navLinks.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && navLinks.classList.contains("open")) { closeMenu(); menuToggle.focus(); }
  });
}

// ---------- Форма «Узнать о местах» на главной: передаёт выбор в заявку ----------
document.querySelector("#availability-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const query = new URLSearchParams();
  if (form.elements.tour.value !== "all") query.set("type", form.elements.tour.value);
  if (form.elements.date.value) query.set("date", form.elements.date.value);
  query.set("travelers", form.elements.travelers.value);
  location.href = `contact.html?${query}`;
});

const dateInput = document.querySelector("#tour-date");
if (dateInput) {
  const today = new Date();
  dateInput.min = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");
}

let savedLanguage = "ru";
try { savedLanguage = new URLSearchParams(location.search).get("lang") || localStorage.getItem("the-road-language") || "ru"; } catch {}
setLanguage(savedLanguage);
// Данные туров, карточки и страницы туров обслуживает tours-live.js (таблица tours в Supabase).

// ---------- Просмотр фото (галерея и фото в отзывах) ----------
// window.ROAD_LIGHTBOX.open(items, index, opener): items — [{ src, alt }].
window.ROAD_LIGHTBOX = (() => {
  let box, img, closeBtn, prevBtn, nextBtn, items = [], index = 0, opener = null;
  const build = () => {
    box = document.createElement("dialog");
    box.className = "lightbox";
    box.innerHTML = '<button class="lightbox-close" type="button">×</button><button class="lightbox-nav lightbox-prev" type="button">←</button><figure><img alt="" /></figure><button class="lightbox-nav lightbox-next" type="button">→</button>';
    document.body.append(box);
    img = box.querySelector("img");
    closeBtn = box.querySelector(".lightbox-close");
    prevBtn = box.querySelector(".lightbox-prev");
    nextBtn = box.querySelector(".lightbox-next");
    prevBtn.addEventListener("click", () => show(index - 1));
    nextBtn.addEventListener("click", () => show(index + 1));
    closeBtn.addEventListener("click", () => box.close());
    box.addEventListener("click", (event) => { if (event.target === box) box.close(); });
    box.addEventListener("keydown", (event) => {
      if (event.key === "ArrowLeft") show(index - 1);
      if (event.key === "ArrowRight") show(index + 1);
    });
    box.addEventListener("close", () => opener?.focus());
  };
  const show = (i) => {
    index = (i + items.length) % items.length;
    img.src = items[index].src;
    img.alt = items[index].alt || "";
  };
  return {
    open(list, start = 0, from = null) {
      if (!list.length) return;
      if (!box) build();
      items = list;
      opener = from;
      closeBtn.setAttribute("aria-label", t("lightbox_close"));
      prevBtn.setAttribute("aria-label", t("aria_prev"));
      nextBtn.setAttribute("aria-label", t("aria_next"));
      prevBtn.hidden = nextBtn.hidden = list.length < 2;
      show(start);
      box.showModal();
    }
  };
})();

const galleryLinks = [...document.querySelectorAll(".gallery-link")];
galleryLinks.forEach((link, i) => link.addEventListener("click", (event) => {
  event.preventDefault();
  const items = galleryLinks.map((item) => ({ src: item.href, alt: item.querySelector("img")?.alt || "" }));
  window.ROAD_LIGHTBOX.open(items, i, link);
}));
