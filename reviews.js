// Отзывы: показ опубликованных (главная, «О компании») и форма отправки (review.html).
// Данные — таблица reviews в Supabase (supabase-reviews.sql), публикует администратор в админке.
(() => {
  const cfg = window.THE_ROAD_SUPABASE || {};
  const i18n = window.ROAD_I18N || { t: (key, fallback) => fallback || key, lang: () => "ru" };
  const t = (key, fallback) => i18n.t(key, fallback);
  const canFetch = Boolean(cfg.url && cfg.publishableKey && typeof fetch === "function");

  // ---------- Показ отзывов ----------
  const grid = document.querySelector("#reviews-grid");
  const PHOTO_OK = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/review-photos\/[0-9a-f-]{36}\.jpg$/;
  let reviews = null;

  const tourTitle = (review) => window.TOUR_I18N?.[i18n.lang()]?.[review.tour_id]?.title || review.tour;
  const monthText = (value) => {
    if (!/^\d{4}-\d{2}$/.test(value || "")) return "";
    const [year, month] = value.split("-").map(Number);
    return new Intl.DateTimeFormat(i18n.lang(), { month: "long", year: "numeric" }).format(new Date(year, month - 1, 15));
  };
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  function renderReviews() {
    if (!grid || !reviews?.length) return;
    const limit = Number(grid.dataset.limit) || 6;
    grid.replaceChildren();
    grid.classList.add("has-reviews");
    for (const review of reviews.slice(0, limit)) {
      const card = el("article", "review-card");
      const stars = el("p", "stars", "★".repeat(review.rating) + "☆".repeat(5 - review.rating));
      stars.setAttribute("aria-label", `${review.rating} / 5`);
      const text = el("p", "review-text", review.text);
      const who = el("div", "review-who");
      const initial = el("span", "review-avatar", (review.name || "?").trim().charAt(0).toUpperCase());
      initial.setAttribute("aria-hidden", "true");
      const meta = el("div");
      meta.append(el("h3", "", review.name));
      const details = [review.country, tourTitle(review), monthText(review.trip_month)].filter(Boolean).join(" · ");
      if (details) meta.append(el("small", "", details));
      who.append(initial, meta);
      const pics = (Array.isArray(review.photos) ? review.photos : []).filter((url) => PHOTO_OK.test(url)).slice(0, 3);
      if (pics.length) {
        const strip = el("div", "review-photos");
        const items = pics.map((src) => ({ src, alt: `${t("review_photo_of", "Фото из отзыва")}: ${review.name}` }));
        pics.forEach((src, i) => {
          const button = el("button", "review-photo");
          button.type = "button";
          button.setAttribute("aria-label", `${t("gallery_open", "Увеличить фото")} ${i + 1}`);
          const image = document.createElement("img");
          image.src = src;
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          button.append(image);
          button.addEventListener("click", () => window.ROAD_LIGHTBOX?.open(items, i, button));
          strip.append(button);
        });
        card.append(stars, text, strip, who);
      } else {
        card.append(stars, text, who);
      }
      grid.append(card);
    }
    const summary = document.querySelector("#reviews-summary");
    if (summary && reviews.length >= 3) {
      const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
      summary.textContent = `★ ${average.toFixed(1)} · ${t("reviews_count", "Отзывов")}: ${reviews.length}`;
      summary.hidden = false;
    }
  }

  if (grid && canFetch) {
    const headers = { apikey: cfg.publishableKey, Authorization: `Bearer ${cfg.publishableKey}` };
    const load = (fields) => fetch(`${cfg.url}/rest/v1/reviews?select=${fields}&order=created_at.desc&limit=60`, { headers })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error("no reviews"))));
    const base = "name,country,tour,tour_id,trip_month,rating,text,created_at";
    // Если supabase-review-photos.sql ещё не запущен, колонки photos нет — грузим без неё.
    load(`${base},photos`).catch(() => load(base))
      .then((data) => { reviews = Array.isArray(data) ? data : []; renderReviews(); })
      .catch(() => {});
    document.addEventListener("the-road-language-change", renderReviews);
  }

  // ---------- Форма отзыва ----------
  const form = document.querySelector("#review-form");
  if (!form) return;
  const result = document.querySelector("#review-result");
  const show = (key) => { result.textContent = t(key); };
  const month = form.elements.month;
  const now = new Date();
  month.max = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  // ---------- Фото к отзыву ----------
  const MAX_PHOTOS = 3;
  const photoInput = form.elements.photos;
  const thumbs = document.querySelector("#review-thumbs");
  const addLabel = document.querySelector("#photo-add");
  let photos = []; // [{ blob, url }]

  async function shrink(file, maxSide = 1600) {
    let source;
    try { source = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch {
      source = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("unsupported"));
        image.src = URL.createObjectURL(file);
      });
    }
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(source.width * scale);
    canvas.height = Math.round(source.height * scale);
    canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.84));
    if (!blob) throw new Error("unsupported");
    return blob;
  }

  function drawThumbs() {
    thumbs.replaceChildren(...photos.map((photo, i) => {
      const item = el("div", "photo-thumb");
      const image = document.createElement("img");
      image.src = photo.url;
      image.alt = "";
      const remove = el("button", "photo-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", t("review_photo_remove", "Убрать фото"));
      remove.addEventListener("click", () => { URL.revokeObjectURL(photo.url); photos.splice(i, 1); drawThumbs(); });
      item.append(image, remove);
      return item;
    }));
    addLabel.hidden = photos.length >= MAX_PHOTOS;
  }

  photoInput.addEventListener("change", async () => {
    const files = [...photoInput.files].filter((file) => file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name));
    photoInput.value = "";
    for (const file of files.slice(0, MAX_PHOTOS - photos.length)) {
      try {
        const blob = await shrink(file);
        photos.push({ blob, url: URL.createObjectURL(blob) });
      } catch {
        show("review_photo_unsupported");
      }
    }
    if (files.length > MAX_PHOTOS - photos.length && photos.length >= MAX_PHOTOS) show("review_photo_max");
    drawThumbs();
  });

  const tourParam = new URLSearchParams(location.search).get("tour") || "";
  if (/^[a-z0-9-]{1,40}$/.test(tourParam)) form.elements.tour.dataset.want = tourParam;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form).entries());
    if (values.website) { form.reset(); show("review_sent"); return; }
    if (!form.reportValidity()) return;
    if (/(https?:\/\/|www\.)/i.test(values.text || "")) { show("review_links"); return; }
    if (Date.now() - Number(localStorage.getItem("the-road-review-sent") || 0) < 10 * 60_000) { show("review_wait"); return; }
    if (!cfg.url || !cfg.publishableKey) { show("inquiry_not_configured"); return; }
    if (!window.supabase?.createClient) { show("inquiry_library_failed"); return; }

    const option = form.elements.tour.selectedOptions[0];
    const clean = (value, max) => String(value || "").trim().slice(0, max);
    const row = {
      name: clean(values.name, 80),
      country: clean(values.country, 60),
      tour: option?.value ? clean(option.dataset.ru || option.textContent, 160) : "",
      tour_id: /^[a-z0-9-]{1,40}$/.test(option?.value || "") ? option.value : "",
      trip_month: /^\d{4}-\d{2}$/.test(values.month || "") ? values.month : "",
      rating: Math.min(5, Math.max(1, parseInt(values.rating, 10) || 5)),
      text: clean(values.text, 2000),
      contact: clean(values.contact, 200),
      lang: i18n.lang()
    };
    // Анонимный клиент: вход в админку из этого же браузера не используется.
    window.__roadReviewClient ||= window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "the-road-public-reviews" }
    });
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    show("inquiry_sending");
    const client = window.__roadReviewClient;
    // Сначала загружаем фото (случайные имена файлов), затем сохраняем отзыв со ссылками на них.
    Promise.all(photos.map(async (photo) => {
      const path = `${crypto.randomUUID()}.jpg`;
      const { error } = await client.storage.from("review-photos").upload(path, photo.blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      if (error) throw error;
      return client.storage.from("review-photos").getPublicUrl(path).data.publicUrl;
    }))
      .catch(() => { throw new Error("photo-upload"); })
      .then((urls) => client.from("reviews").insert(urls.length ? { ...row, photos: urls } : row))
      .then(({ error, status }) => {
        if (error) {
          if (status === 429 || error.code === "PT429") show("review_limit");
          else if (error.code === "PT400" || error.message === "links_not_allowed") show("review_links");
          else show("review_failed");
          return;
        }
        localStorage.setItem("the-road-review-sent", String(Date.now()));
        form.reset();
        photos.forEach((photo) => URL.revokeObjectURL(photo.url));
        photos = [];
        drawThumbs();
        show("review_sent");
      })
      .catch((error) => show(error?.message === "photo-upload" ? "review_photo_failed" : "inquiry_offline"))
      .finally(() => { submit.disabled = false; });
  });
})();
