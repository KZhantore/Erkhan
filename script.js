const translations = window.TRANSLATIONS;

function setLanguage(lang) {
  if (!Object.hasOwn(translations, lang)) lang = "ru";
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((element) => {
    const key = element.dataset.i18n;
    if (!Object.hasOwn(element.dataset, "i18nOriginal")) {
      element.dataset.i18nOriginal = element.innerHTML;
    }
    element.innerHTML = translations[lang][key] ?? element.dataset.i18nOriginal;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((element) => {
    const key = element.dataset.i18nPlaceholder;
    if (!Object.hasOwn(element.dataset, "i18nPlaceholderOriginal")) {
      element.dataset.i18nPlaceholderOriginal = element.placeholder;
    }
    element.placeholder = translations[lang][key] ?? element.dataset.i18nPlaceholderOriginal;
  });
  document.querySelectorAll(".lang").forEach((button) => {
    button.classList.toggle("active", button.dataset.lang === lang);
  });
  if (menuToggle && navLinks) {
    const isOpen = navLinks.classList.contains("open");
    menuToggle.setAttribute("aria-label", translations[lang][isOpen ? "menu_close" : "menu_open"]);
  }
  document.dispatchEvent(new CustomEvent("the-road-language-change", { detail: { lang } }));
  try { localStorage.setItem("the-road-language", lang); } catch {}
}

document.querySelectorAll(".lang").forEach((button) => {
  button.addEventListener("click", () => setLanguage(button.dataset.lang));
});

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
document.querySelector("#inquiry-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const config = window.THE_ROAD_SUPABASE || {};
  const configured = Boolean(config.url && config.publishableKey);
  if (configured) {
    if (!window.supabase?.createClient) {
      const copy = translations[document.documentElement.lang] || {};
      document.querySelector("#inquiry-result").textContent = copy.inquiry_library_failed || "Не загрузилась библиотека отправки. Обновите страницу или свяжитесь с нами напрямую.";
      return;
    }
    window.__roadClient ||= window.supabase.createClient(config.url, config.publishableKey);
    const client = window.__roadClient;
    client.from("inquiries").insert({name:values.name, contact:values.contact, trip:values.trip || "", message:values.message || ""})
      .then(({error}) => {
        const result = document.querySelector("#inquiry-result");
        const copy = translations[document.documentElement.lang] || {};
        if (error) { result.textContent = copy.inquiry_failed || "Не удалось отправить заявку. Попробуйте позже или свяжитесь с нами напрямую."; return; }
        form.reset();
        result.textContent = copy.inquiry_sent || "Заявка отправлена. Мы свяжемся с вами.";
      }).catch(() => {
        const copy = translations[document.documentElement.lang] || {};
        document.querySelector("#inquiry-result").textContent = copy.inquiry_offline || "Не удалось связаться с сервером. Попробуйте позже или напишите нам напрямую.";
      });
    return;
  }
  const copy = translations[document.documentElement.lang] || {};
  document.querySelector("#inquiry-result").textContent = copy.inquiry_not_configured || "Форма пока не подключена к серверу. Попробуйте позже или свяжитесь с нами напрямую.";
});
// Keep the core booking and legal information reachable from every static page.
const footerGrid = document.querySelector("footer .footer-grid");
if (footerGrid && !footerGrid.querySelector('[data-legal-links]')) {
  const legalColumn = document.createElement("div");
  legalColumn.dataset.legalLinks = "true";
  legalColumn.innerHTML = '<h3 data-i18n="legal_heading">Условия</h3><a href="policy.html#booking" data-i18n="legal_booking">Бронирование</a><a href="policy.html#payment" data-i18n="legal_payment">Оплата и возврат</a><a href="policy.html#terms" data-i18n="legal_trip">Условия поездки</a><a href="policy.html#privacy" data-i18n="legal_privacy">Конфиденциальность</a><a href="policy.html#notice" data-i18n="legal_notice">Юридическое уведомление</a>';
  footerGrid.append(legalColumn);
}
if (menuToggle) menuToggle.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", translations[document.documentElement.lang][open ? "menu_close" : "menu_open"]);
});
if (navLinks) navLinks.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  navLinks.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", translations[document.documentElement.lang].menu_open);
}));

document.querySelector("#availability-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const type = form.elements.tour.value;
  const destinations = { all:"tours", group:"tours", private:"private", photo:"photo" };
  const destination = document.getElementById(destinations[type] || "tours");
  const date = form.elements.date.value;
  const travelers = form.elements.travelers.value;
  const category = form.elements.tour.selectedOptions[0].textContent;
  const result = document.querySelector("#booking-result");
  const copy = translations[document.documentElement.lang] || {};
  result.textContent = [
    `${copy.booking_section || "Раздел"}: ${category}`,
    date && `${copy.booking_date || "Дата"}: ${date}`,
    `${copy.booking_travelers || "Гостей"}: ${travelers}`
  ].filter(Boolean).join(" · ");
  result.hidden = false;
  form.classList.add("has-result");
  form.parentElement.classList.add("has-result");
  destination.scrollIntoView({ behavior:"smooth", block:"start" });
});

const dateInput = document.querySelector("#tour-date");
const today = new Date();
if (dateInput) dateInput.min = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, "0"), String(today.getDate()).padStart(2, "0")].join("-");

let savedLanguage = "ru";
try { savedLanguage = localStorage.getItem("the-road-language") || "ru"; } catch {}
setLanguage(savedLanguage);
// Данные туров, карточки и страницы туров обслуживает tours-live.js (таблица tours в Supabase).
