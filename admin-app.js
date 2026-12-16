const labels = { new: "Новая", contacted: "Связались", done: "Завершена" };
const config = window.THE_ROAD_SUPABASE || {};
const ready = Boolean(config.url && config.publishableKey && window.supabase?.createClient);
const client = ready ? window.supabase.createClient(config.url, config.publishableKey) : null;
const loginCard = document.querySelector("#login-card");
const dashboard = document.querySelector("#dashboard");
const setupNotice = document.querySelector("#setup-notice");
const list = document.querySelector("#request-list");
const search = document.querySelector("#search");
const filter = document.querySelector("#filter");
let requests = [];

if (!ready) {
  loginCard.hidden = true;
  dashboard.hidden = false;
  setupNotice.hidden = false;
  setupNotice.textContent = "Supabase пока не настроен. Добавьте адрес проекта и publishable key в supabase-config.js. Локальные заявки остались в прежнем браузерном хранилище и отдельно здесь не отображаются.";
}

function showSignedIn(signedIn) {
  loginCard.hidden = signedIn;
  dashboard.hidden = !signedIn;
}

async function loadRequests() {
  const { data, error } = await client.from("inquiries")
    .select("id,name,contact,trip,message,status,created_at")
    .order("created_at", { ascending: false });
  if (error) {
    document.querySelector("#dashboard-message").textContent = "Не удалось загрузить заявки. Проверьте, что SQL-схема установлена и ваш User UID добавлен в admin_users.";
    return;
  }
  document.querySelector("#dashboard-message").textContent = "";
  requests = data || [];
  render();
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return;
  const fields = new FormData(event.currentTarget);
  const { error } = await client.auth.signInWithPassword({
    email: fields.get("email"),
    password: fields.get("password")
  });
  if (error) {
    let message = "Не удалось войти. Проверьте email, пароль и доступ администратора.";
    if (error.code === "invalid_credentials") message = "Неверный email или пароль.";
    if (error.code === "email_not_confirmed") message = "Email администратора не подтверждён. Подтвердите адрес в Supabase Authentication.";
    if (error.code === "over_request_rate_limit") message = "Слишком много попыток входа. Подождите несколько минут.";
    document.querySelector("#auth-message").textContent = message;
  } else {
    document.querySelector("#auth-message").textContent = "";
  }
  if (!error) {
    showSignedIn(true);
    loadTours();
    await loadRequests();
  }
});

document.querySelector("#logout").addEventListener("click", async () => {
  await client.auth.signOut();
  showSignedIn(false);
});

function render() {
  document.querySelector("#total").textContent = requests.length;
  document.querySelector("#new-count").textContent = requests.filter((item) => item.status === "new").length;
  list.replaceChildren();
  const query = search.value.trim().toLowerCase();
  const visible = requests.filter((item) =>
    (filter.value === "all" || item.status === filter.value) &&
    [item.name, item.contact, item.trip, item.message].some((value) => (value || "").toLowerCase().includes(query))
  );
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = requests.length ? "По вашему запросу ничего не найдено." : "Заявок пока нет.";
    list.append(empty);
    return;
  }
  for (const item of visible) {
    const card = document.createElement("article");
    card.className = "request";
    const content = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = item.name || "Без имени";
    content.append(title);
    const date = document.createElement("time");
    date.dateTime = item.created_at;
    date.textContent = new Date(item.created_at).toLocaleString("ru-RU");
    content.append(date);
    for (const [label, value] of [["Контакт", item.contact], ["Тур и даты", item.trip], ["Сообщение", item.message]]) {
      if (!value) continue;
      const paragraph = document.createElement("p");
      paragraph.textContent = `${label}: ${value}`;
      content.append(paragraph);
    }
    const actions = document.createElement("div");
    actions.className = "request-actions";
    const status = document.createElement("select");
    status.setAttribute("aria-label", "Статус заявки");
    for (const [key, label] of Object.entries(labels)) {
      const option = document.createElement("option");
      option.value = key;
      option.textContent = label;
      option.selected = item.status === key;
      status.append(option);
    }
    status.addEventListener("change", async () => {
      const { error } = await client.from("inquiries").update({ status: status.value }).eq("id", item.id);
      if (error) alert("Не удалось обновить статус заявки.");
      else await loadRequests();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Удалить";
    remove.addEventListener("click", async () => {
      if (!confirm("Удалить эту заявку?")) return;
      const { error } = await client.from("inquiries").delete().eq("id", item.id);
      if (error) alert("Не удалось удалить заявку.");
      else await loadRequests();
    });
    actions.append(status, remove);
    card.append(content, actions);
    list.append(card);
  }
}

search.addEventListener("input", render);
filter.addEventListener("change", render);
document.querySelector("#export").addEventListener("click", () => {
  const quote = (value) => `"${String(value || "").replaceAll('"', '""')}"`;
  const rows = [["Имя", "Контакт", "Тур и даты", "Сообщение", "Статус", "Дата"], ...requests.map((item) => [item.name, item.contact, item.trip, item.message, labels[item.status] || item.status, item.created_at])];
  const csv = rows.map((row) => row.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "the-road-zayavki.csv";
  link.click();
  URL.revokeObjectURL(url);
});

if (client) {
  client.auth.getSession().then(({ data }) => {
    if (data.session) {
      showSignedIn(true);
      loadTours();
      loadRequests();
    }
  });
}

// ---------- Туры: цены, фото, описания ----------
const IMAGE_OK = /^(images\/[\w.-]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/tour-images\/[\w.-]+)$/i;
const SECTION_TITLES = { group: "ГРУППОВЫЕ ТУРЫ", private: "ИНДИВИДУАЛЬНЫЕ ТУРЫ", photo: "ФОТОЭКСПЕДИЦИИ" };
const tourList = document.querySelector("#tour-list");
const toursMessage = document.querySelector("#tours-message");

function selectTab(name) {
  const isTours = name === "tours";
  document.querySelector("#panel-requests").hidden = isTours;
  document.querySelector("#panel-tours").hidden = !isTours;
  document.querySelector("#tab-requests").setAttribute("aria-selected", String(!isTours));
  document.querySelector("#tab-tours").setAttribute("aria-selected", String(isTours));
}
document.querySelector("#tab-requests").addEventListener("click", () => selectTab("requests"));
document.querySelector("#tab-tours").addEventListener("click", () => selectTab("tours"));

function itineraryToText(items) {
  return (Array.isArray(items) ? items : []).map((item) => `${item[0] ?? ""} | ${item[1] ?? ""}`).join("\n");
}
function textToItinerary(text) {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line, index) => {
    const cut = line.indexOf("|");
    return cut > 0 ? [line.slice(0, cut).trim(), line.slice(cut + 1).trim()] : [`День ${index + 1}`, line];
  });
}

async function resizeToJpeg(file, maxWidth = 1600) {
  let bitmap;
  let imageUrl;
  try {
    if (typeof createImageBitmap === "function") {
      try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); }
      catch { bitmap = await createImageBitmap(file); }
    }
  } catch {
    // Применяется для форматов, которые createImageBitmap не поддерживает.
  }

  if (!bitmap) {
    imageUrl = URL.createObjectURL(file);
    bitmap = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Формат снимка не поддерживается браузером"));
      image.src = imageUrl;
    });
  }

  const scale = Math.min(1, maxWidth / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (typeof bitmap.close === "function") bitmap.close();
  if (imageUrl) URL.revokeObjectURL(imageUrl);
  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
    if (blob && blob.size < 4.5 * 1024 * 1024) return blob;
  }
  throw new Error("too large");
}

async function loadTours() {
  if (!client) return;
  const { data, error } = await client.from("tours").select("*").order("sort", { ascending: true });
  if (error) {
    toursMessage.textContent = "Не удалось загрузить туры. Выполните файл supabase-tours.sql в Supabase SQL Editor и проверьте, что ваш аккаунт добавлен в admin_users.";
    return;
  }
  toursMessage.textContent = "";
  renderTours(data || []);
}

function field(labelText, control, hint) {
  const label = document.createElement("label");
  label.append(labelText);
  if (hint) { const small = document.createElement("small"); small.textContent = hint; label.append(small); }
  label.append(control);
  return label;
}
function textInput(value, max) {
  const input = document.createElement("input");
  input.type = "text"; input.value = value || ""; input.maxLength = max;
  return input;
}
function textArea(value, max, extraClass) {
  const area = document.createElement("textarea");
  area.value = value || ""; area.maxLength = max;
  if (extraClass) area.className = extraClass;
  return area;
}

function renderTours(rows) {
  tourList.replaceChildren();
  let lastSection = "";
  for (const row of rows) {
    if (row.section !== lastSection) {
      lastSection = row.section;
      const heading = document.createElement("div");
      heading.className = "t-group";
      heading.textContent = SECTION_TITLES[row.section] || row.section;
      tourList.append(heading);
    }
    tourList.append(buildTourEditor(row));
  }
  if (!rows.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "Туров пока нет. Выполните supabase-tours.sql в Supabase SQL Editor.";
    tourList.append(empty);
  }
}

function buildTourEditor(row) {
  const details = document.createElement("details");
  details.className = "t-item";
  let image = row.image || "";

  const summary = document.createElement("summary");
  const thumb = document.createElement("div");
  thumb.className = "t-thumb";
  const sum = document.createElement("div");
  sum.className = "t-sum";
  const sumTitle = document.createElement("strong");
  const sumPrice = document.createElement("span");
  sum.append(sumTitle, sumPrice);
  const badge = document.createElement("span");
  badge.className = "t-badge";
  summary.append(thumb, sum, badge);

  const form = document.createElement("div");
  form.className = "t-form";

  const price = textInput(row.price, 40);
  const active = document.createElement("input");
  active.type = "checkbox"; active.checked = row.active !== false;
  const activeLabel = document.createElement("label");
  activeLabel.className = "t-check";
  activeLabel.append(active, "Показывать тур на сайте");

  const title = textInput(row.title, 160);
  const subtitle = textInput(row.subtitle, 200);
  const days = textInput(row.days, 40);
  const format = textInput(row.format, 80);
  const description = textArea(row.description, 3000);
  const itinerary = textArea(itineraryToText(row.itinerary), 6000, "t-itin");

  const preview = document.createElement("img");
  preview.alt = "Текущее фото тура";
  const fileInput = document.createElement("input");
  fileInput.type = "file"; fileInput.accept = "image/*"; fileInput.hidden = true;
  const pick = document.createElement("button");
  pick.type = "button"; pick.className = "button button-small"; pick.textContent = "Загрузить новое фото";
  pick.addEventListener("click", () => fileInput.click());
  const photoRow = document.createElement("div");
  photoRow.className = "t-photo";
  photoRow.append(preview, pick, fileInput);

  const save = document.createElement("button");
  save.type = "button"; save.className = "button"; save.textContent = "Сохранить";
  const message = document.createElement("span");
  message.className = "t-msg"; message.setAttribute("role", "status");
  const actions = document.createElement("div");
  actions.className = "t-actions";
  actions.append(save, message);

  const row2 = document.createElement("div");
  row2.className = "t-row";
  row2.append(field("Цена", price, "Как на сайте: $549 или «по запросу»"), field("Длительность", days));
  const row3 = document.createElement("div");
  row3.className = "t-row";
  row3.append(field("Формат", format), field("Подзаголовок на странице тура", subtitle));
  form.append(
    activeLabel, row2,
    field("Фото", photoRow, "Можно выбрать снимок из галереи телефона, он уменьшится автоматически"),
    field("Название на странице тура", title),
    row3,
    field("Описание", description),
    field("Маршрут по дням", itinerary, "Один день в строке: День 1 | Что делаем"),
    actions
  );

  function refreshSummary() {
    sumTitle.textContent = title.value || row.id;
    sumPrice.textContent = `${price.value || "цена не указана"} · ${days.value}`;
    badge.textContent = active.checked ? "На сайте" : "Скрыт";
    badge.classList.toggle("off", !active.checked);
    if (IMAGE_OK.test(image)) {
      thumb.style.backgroundImage = `url("${image}")`;
      preview.src = image;
    }
  }
  refreshSummary();
  for (const element of [title, price, days, active]) element.addEventListener("input", refreshSummary);

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    message.className = "t-msg"; message.textContent = "Загружаю фото…";
    try {
      const blob = await resizeToJpeg(file);
      const path = `${row.id}-${Date.now()}.jpg`;
      const { error } = await client.storage.from("tour-images").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      if (error) throw error;
      image = client.storage.from("tour-images").getPublicUrl(path).data.publicUrl;
      refreshSummary();
      message.textContent = "Фото загружено. Нажмите «Сохранить», чтобы оно появилось на сайте.";
    } catch (error) {
      message.className = "t-msg err";
      const detail = error?.message ? ` (${error.message})` : "";
      message.textContent = `Не удалось загрузить фото.${detail}`;
    }
    fileInput.value = "";
  });

  save.addEventListener("click", async () => {
    message.className = "t-msg";
    if (!title.value.trim()) { message.className = "t-msg err"; message.textContent = "Укажите название тура."; return; }
    save.disabled = true; message.textContent = "Сохраняю…";
    const payload = {
      title: title.value.trim(), subtitle: subtitle.value.trim(), days: days.value.trim(), format: format.value.trim(),
      price: price.value.trim(), description: description.value.trim(), itinerary: textToItinerary(itinerary.value),
      image, active: active.checked
    };
    const { data, error } = await client.from("tours").update(payload).eq("id", row.id).select("id");
    save.disabled = false;
    if (error || !data?.length) {
      message.className = "t-msg err";
      message.textContent = error?.code === "23514"
        ? "Не сохранено: слишком длинный текст в одном из полей."
        : "Не сохранено. Войдите заново и проверьте, что у вашего аккаунта есть доступ администратора.";
      return;
    }
    message.textContent = "Сохранено. Сайт уже обновлён.";
  });

  details.append(summary, form);
  return details;
}
