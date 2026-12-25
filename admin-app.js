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

// ---------- Вход, сброс пароля, двухэтапная проверка ----------
const authMessage = document.querySelector("#auth-message");
const say = (el, text, ok = false) => { el.textContent = text; el.classList.toggle("ok", ok); };
let recovering = false;

function showAuthView(id) {
  for (const view of ["auth-login", "auth-mfa", "auth-forgot", "auth-reset"]) document.querySelector(`#${view}`).hidden = view !== id;
  say(authMessage, "");
  document.querySelector(`#${id} input`)?.focus();
}
document.querySelectorAll("[data-auth-view]").forEach((button) => button.addEventListener("click", () => showAuthView(button.dataset.authView)));

// Пароль: не короче 10 символов, есть буквы и цифры.
function passwordProblem(password, repeat) {
  if (password !== repeat) return "Пароли не совпадают.";
  if (password.length < 10 || !/\p{L}/u.test(password) || !/\d/.test(password)) return "Пароль: минимум 10 символов, буквы и цифры.";
  return "";
}

// Защита от подбора в этом браузере: после 3 неудач — пауза, каждый раз вдвое дольше (до 15 минут).
// Основной лимит попыток всё равно стоит на стороне Supabase.
const LOCK_KEY = "the-road-admin-lock";
const lockState = () => { try { return JSON.parse(localStorage.getItem(LOCK_KEY)) || { fails: 0, until: 0 }; } catch { return { fails: 0, until: 0 }; } };
function lockedSeconds() { return Math.max(0, Math.ceil((lockState().until - Date.now()) / 1000)); }
function registerFail() {
  const state = lockState();
  state.fails += 1;
  if (state.fails >= 3) state.until = Date.now() + Math.min(15 * 60, 30 * 2 ** (state.fails - 3)) * 1000;
  localStorage.setItem(LOCK_KEY, JSON.stringify(state));
}
const clearFails = () => localStorage.removeItem(LOCK_KEY);
const waitText = (sec) => sec >= 60 ? `${Math.ceil(sec / 60)} мин.` : `${sec} сек.`;

async function verifiedTotp() {
  const { data } = await client.auth.mfa.listFactors();
  return (data?.totp || []).find((factor) => factor.status === "verified") || null;
}
async function needsMfa() {
  const { data } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  return data?.nextLevel === "aal2" && data.currentLevel !== "aal2";
}
async function verifyCode(code) {
  const factor = await verifiedTotp();
  if (!factor) return { message: "Двухэтапная проверка не найдена." };
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code: String(code).trim() });
  return error;
}

async function enterDashboard() {
  showSignedIn(true);
  startIdleTimer();
  loadTours();
  loadReviews();
  await loadRequests();
}
// После входа: если включена двухэтапная проверка — сначала код.
async function afterSignIn() {
  if (await needsMfa()) { showSignedIn(false); showAuthView("auth-mfa"); return; }
  await enterDashboard();
}

document.querySelector("#login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!client) return;
  const wait = lockedSeconds();
  if (wait) { say(authMessage, `Слишком много неудачных попыток. Подождите ${waitText(wait)}`); return; }
  const form = event.currentTarget;
  const fields = new FormData(form);
  const button = form.querySelector("button");
  button.disabled = true;
  const { error } = await client.auth.signInWithPassword({ email: String(fields.get("email")).trim(), password: fields.get("password") });
  button.disabled = false;
  if (error) {
    let message = "Не удалось войти. Проверьте email и пароль.";
    if (error.code === "invalid_credentials") { registerFail(); message = "Неверный email или пароль."; }
    if (error.code === "email_not_confirmed") message = "Email администратора не подтверждён.";
    if (error.code === "over_request_rate_limit" || error.status === 429) message = "Слишком много попыток входа. Подождите несколько минут.";
    const left = lockedSeconds();
    say(authMessage, left ? `${message} Следующая попытка через ${waitText(left)}` : message);
    return;
  }
  clearFails();
  form.reset();
  await afterSignIn();
});

document.querySelector("#mfa-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const wait = lockedSeconds();
  if (wait) { say(authMessage, `Слишком много неверных кодов. Подождите ${waitText(wait)}`); return; }
  const form = event.currentTarget;
  const error = await verifyCode(new FormData(form).get("code"));
  if (error) { registerFail(); say(authMessage, "Неверный или устаревший код. Попробуйте ещё раз."); return; }
  clearFails();
  form.reset();
  await enterDashboard();
});
document.querySelector("#mfa-cancel").addEventListener("click", async () => { await client.auth.signOut(); showAuthView("auth-login"); });

document.querySelector("#forgot-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button");
  button.disabled = true;
  const redirectTo = `${location.origin}${location.pathname}`;
  const { error } = await client.auth.resetPasswordForEmail(String(new FormData(form).get("email")).trim(), { redirectTo });
  button.disabled = false;
  // Одинаковый ответ для любого адреса, чтобы по форме нельзя было узнать, есть ли такой аккаунт.
  if (error && (error.status === 429 || error.code === "over_email_send_rate_limit")) { say(authMessage, "Письмо уже отправлялось недавно. Подождите и попробуйте снова."); return; }
  form.reset();
  say(authMessage, "Если такой аккаунт есть, письмо со ссылкой уже отправлено. Проверьте почту и папку «Спам».", true);
});

document.querySelector("#reset-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  const problem = passwordProblem(fields.get("password"), fields.get("password2"));
  if (problem) { say(authMessage, problem); return; }
  const codeLabel = form.querySelector(".reset-code");
  if (await needsMfa()) {
    if (codeLabel.hidden) { codeLabel.hidden = false; codeLabel.querySelector("input").required = true; say(authMessage, "Введите код из приложения-аутентификатора."); return; }
    const error = await verifyCode(fields.get("code"));
    if (error) { say(authMessage, "Неверный или устаревший код."); return; }
  }
  const { error } = await client.auth.updateUser({ password: fields.get("password") });
  if (error) {
    say(authMessage, error.code === "same_password" ? "Новый пароль совпадает со старым." : error.code === "weak_password" ? "Пароль слишком простой или встречался в утечках. Выберите другой." : "Не удалось сохранить пароль. Запросите новую ссылку.");
    return;
  }
  recovering = false;
  form.reset();
  history.replaceState(null, "", location.pathname);
  await enterDashboard();
});

// Ссылка из письма открывает страницу в режиме восстановления.
if (client) {
  client.auth.onAuthStateChange((event) => {
    if (event === "PASSWORD_RECOVERY") { recovering = true; showSignedIn(false); showAuthView("auth-reset"); }
    if (event === "SIGNED_OUT") { stopIdleTimer(); showSignedIn(false); }
  });
  if (/error_code=otp_expired|error=access_denied/.test(location.hash)) {
    say(authMessage, "Ссылка устарела или уже использована. Запросите новую.");
    history.replaceState(null, "", location.pathname);
  }
  client.auth.getSession().then(({ data }) => {
    if (data.session && !recovering && !/type=recovery/.test(location.hash)) afterSignIn();
  });
}

// Автовыход после 30 минут бездействия.
const IDLE_MS = 30 * 60 * 1000;
let idleTimer = 0;
const resetIdle = () => {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    await client.auth.signOut();
    showAuthView("auth-login");
    say(authMessage, "Вы вышли автоматически после 30 минут бездействия.");
  }, IDLE_MS);
};
const IDLE_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"];
function startIdleTimer() { IDLE_EVENTS.forEach((name) => addEventListener(name, resetIdle, { passive: true })); resetIdle(); }
function stopIdleTimer() { clearTimeout(idleTimer); IDLE_EVENTS.forEach((name) => removeEventListener(name, resetIdle)); }

document.querySelector("#logout").addEventListener("click", async () => {
  await client.auth.signOut();
  showAuthView("auth-login");
});
document.querySelector("#logout-all").addEventListener("click", async () => {
  if (!confirm("Завершить все сеансы, включая этот?")) return;
  await client.auth.signOut({ scope: "global" });
  showAuthView("auth-login");
  say(authMessage, "Все сеансы завершены.", true);
});

// ---------- Вкладка «Безопасность» ----------
const passwordMessage = document.querySelector("#password-message");
document.querySelector("#password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = new FormData(form);
  passwordMessage.className = "t-msg err";
  const problem = passwordProblem(fields.get("password"), fields.get("password2"));
  if (problem) { passwordMessage.textContent = problem; return; }
  const { error } = await client.auth.updateUser({ password: fields.get("password") });
  if (error) {
    passwordMessage.textContent = error.code === "same_password" ? "Новый пароль совпадает со старым." : error.code === "weak_password" ? "Пароль слишком простой или встречался в утечках." : error.code === "reauthentication_needed" ? "Для смены пароля выйдите и войдите заново." : "Не удалось сменить пароль.";
    return;
  }
  form.reset();
  passwordMessage.className = "t-msg";
  passwordMessage.textContent = "Пароль изменён.";
});

const mfaStatus = document.querySelector("#mfa-status");
const mfaEnroll = document.querySelector("#mfa-enroll");
const mfaMessage = document.querySelector("#mfa-message");
let enrollingId = "";

async function refreshMfa() {
  mfaEnroll.hidden = true;
  mfaStatus.replaceChildren();
  const factor = await verifiedTotp();
  const state = document.createElement("p");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-small";
  if (factor) {
    state.innerHTML = 'Статус: <span class="mfa-on">включена</span>';
    button.textContent = "Отключить";
    button.classList.add("button-danger");
    button.addEventListener("click", async () => {
      if (!confirm("Отключить двухэтапную проверку? Вход снова будет только по паролю.")) return;
      const { error } = await client.auth.mfa.unenroll({ factorId: factor.id });
      mfaMessage.className = error ? "t-msg err" : "t-msg";
      mfaMessage.textContent = error ? "Не удалось отключить. Выйдите и войдите заново с кодом." : "Двухэтапная проверка отключена.";
      refreshMfa();
    });
  } else {
    state.innerHTML = 'Статус: <span class="mfa-off">выключена</span>';
    button.textContent = "Включить";
    button.addEventListener("click", startEnroll);
  }
  mfaStatus.append(state, button);
}

async function startEnroll() {
  mfaMessage.className = "t-msg";
  mfaMessage.textContent = "";
  // Убираем недоделанные попытки подключения, иначе Supabase не даст создать новую.
  const { data: list } = await client.auth.mfa.listFactors();
  for (const factor of (list?.all || []).filter((item) => item.status !== "verified")) await client.auth.mfa.unenroll({ factorId: factor.id });
  const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `THE ROAD ${new Date().toISOString().slice(0, 10)}` });
  if (error) { mfaMessage.className = "t-msg err"; mfaMessage.textContent = "Не удалось начать подключение. Проверьте, что MFA (TOTP) включена в настройках Supabase Auth."; return; }
  enrollingId = data.id;
  document.querySelector("#mfa-qr").src = data.totp.qr_code;
  document.querySelector("#mfa-secret").textContent = data.totp.secret;
  mfaEnroll.hidden = false;
  mfaEnroll.querySelector("input").focus();
}

document.querySelector("#mfa-enroll-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId: enrollingId, code: String(new FormData(form).get("code")).trim() });
  if (error) { mfaMessage.className = "t-msg err"; mfaMessage.textContent = "Код не подошёл. Проверьте время на телефоне и введите свежий код."; return; }
  form.reset();
  mfaMessage.className = "t-msg";
  mfaMessage.textContent = "Готово: двухэтапная проверка включена. Теперь при входе понадобится код.";
  refreshMfa();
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


// ---------- Туры: цены, фото, описания ----------
const IMAGE_OK = /^(images\/[\w.-]+|https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\/tour-images\/[\w.-]+)$/i;
const SECTION_TITLES = { group: "ГРУППОВЫЕ ТУРЫ", private: "ИНДИВИДУАЛЬНЫЕ ТУРЫ", photo: "ФОТОЭКСПЕДИЦИИ" };
const tourList = document.querySelector("#tour-list");
const toursMessage = document.querySelector("#tours-message");

function selectTab(name) {
  for (const tab of ["requests", "tours", "reviews", "hero", "security"]) {
    document.querySelector(`#panel-${tab}`).hidden = tab !== name;
    document.querySelector(`#tab-${tab}`).setAttribute("aria-selected", String(tab === name));
  }
  if (name === "security") refreshMfa();
  if (name === "hero") loadHero();
  if (name === "reviews") loadReviews();
}
for (const tab of ["requests", "tours", "reviews", "hero", "security"]) document.querySelector(`#tab-${tab}`).addEventListener("click", () => selectTab(tab));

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
  // Поле появляется после выполнения supabase-premium.sql (колонка price_premium).
  const hasPremium = Object.hasOwn(row, "price_premium");
  const pricePremium = textInput(row.price_premium || "", 40);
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
  row2.append(field("Цена «Базовый»", price, "Как на сайте: $549 или «по запросу»"), field("Длительность", days));
  const rowPremium = document.createElement("div");
  rowPremium.className = "t-row";
  rowPremium.append(hasPremium
    ? field("Цена «Премиум»", pricePremium, "Пусто = на сайте «по запросу»")
    : field("Цена «Премиум»", document.createTextNode("Чтобы включить, выполните файл supabase-premium.sql в Supabase → SQL Editor и обновите страницу.")));
  const row3 = document.createElement("div");
  row3.className = "t-row";
  row3.append(field("Формат", format), field("Подзаголовок на странице тура", subtitle));
  form.append(
    activeLabel, row2, rowPremium,
    field("Фото", photoRow, "Можно выбрать снимок из галереи телефона, он уменьшится автоматически"),
    field("Название на странице тура", title),
    row3,
    field("Описание", description),
    field("Маршрут по дням", itinerary, "Один день в строке: День 1 | Что делаем"),
    actions
  );

  function refreshSummary() {
    sumTitle.textContent = title.value || row.id;
    const premiumText = hasPremium ? ` / Премиум ${pricePremium.value || "по запросу"}` : "";
    sumPrice.textContent = `${price.value || "цена не указана"}${premiumText} · ${days.value}`;
    badge.textContent = active.checked ? "На сайте" : "Скрыт";
    badge.classList.toggle("off", !active.checked);
    if (IMAGE_OK.test(image)) {
      thumb.style.backgroundImage = `url("${image}")`;
      preview.src = image;
    }
  }
  refreshSummary();
  for (const element of [title, price, pricePremium, days, active]) element.addEventListener("input", refreshSummary);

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
    if (hasPremium) payload.price_premium = pricePremium.value.trim();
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


// ---------- Главное фото (фон первого экрана на главной) ----------
const HERO_DEFAULTS = { hero: "images/hero-night.jpg", hero_mobile: "images/hero-night-mobile.jpg" };
const HERO_WIDTH = { hero: 2400, hero_mobile: 1200 };
const heroMessage = document.querySelector("#hero-message");
let heroLoaded = false;

async function loadHero() {
  if (heroLoaded) return;
  const { data, error } = await client.from("site_settings").select("id,image");
  if (error) {
    heroMessage.textContent = "Чтобы менять главное фото, выполните файл supabase-hero.sql в Supabase → SQL Editor и обновите страницу.";
    return;
  }
  heroMessage.textContent = "";
  heroLoaded = true;
  const saved = Object.fromEntries((data || []).map((row) => [row.id, row.image]));
  document.querySelectorAll("[data-hero]").forEach((card) => setupHeroCard(card, saved[card.dataset.hero] || ""));
}

function setupHeroCard(card, initial) {
  const id = card.dataset.hero;
  const img = card.querySelector("img");
  const actions = card.querySelector(".hero-actions");
  const message = card.querySelector(".t-msg");
  let current = initial;     // сохранено в базе
  let pending = initial;     // выбрано, но ещё не сохранено
  const fileInput = Object.assign(document.createElement("input"), { type: "file", accept: "image/*", hidden: true });
  const pick = Object.assign(document.createElement("button"), { type: "button", className: "button button-small button-light", textContent: "Выбрать фото" });
  const save = Object.assign(document.createElement("button"), { type: "button", className: "button button-small", textContent: "Сохранить" });
  const reset = Object.assign(document.createElement("button"), { type: "button", className: "button button-small button-light", textContent: "Вернуть стандартное" });
  actions.replaceChildren(fileInput, pick, save, reset);

  const show = () => {
    img.src = IMAGE_OK.test(pending) ? pending : HERO_DEFAULTS[id];
    save.disabled = pending === current;
    reset.disabled = !pending;
  };
  const say = (text, isError = false) => { message.className = isError ? "t-msg err" : "t-msg"; message.textContent = text; };
  show();

  pick.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    fileInput.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { say("Это не фото. Выберите снимок JPG, PNG или HEIC.", true); return; }
    say("Загружаю фото…");
    pick.disabled = true;
    try {
      const blob = await resizeToJpeg(file, HERO_WIDTH[id]);
      const path = `${id.replace("_", "-")}-${Date.now()}.jpg`;
      const { error } = await client.storage.from("tour-images").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      if (error) throw error;
      pending = client.storage.from("tour-images").getPublicUrl(path).data.publicUrl;
      show();
      say("Фото загружено. Нажмите «Сохранить», чтобы оно появилось на сайте.");
    } catch (error) {
      say(`Не удалось загрузить фото.${error?.message ? ` (${error.message})` : ""}`, true);
    } finally {
      pick.disabled = false;
    }
  });

  async function store(value, okText) {
    save.disabled = reset.disabled = true;
    say("Сохраняю…");
    const { data, error } = await client.from("site_settings").update({ image: value }).eq("id", id).select("id");
    if (error || !data?.length) { say("Не сохранено. Войдите заново и проверьте доступ администратора.", true); show(); return; }
    current = pending = value;
    show();
    say(okText);
  }
  save.addEventListener("click", () => store(pending, "Сохранено. Главная страница уже показывает новое фото."));
  reset.addEventListener("click", () => {
    if (!confirm("Вернуть стандартное фото?")) return;
    pending = "";
    store("", "Возвращено стандартное фото.");
  });
}


// ---------- Отзывы: модерация ----------
const REVIEW_STATUS = { pending: "На проверке", published: "Опубликован", hidden: "Скрыт" };
const LANG_NAMES = { ru: "русский", kk: "казахский", en: "английский", tr: "турецкий", de: "немецкий", ko: "корейский", zh: "китайский" };
const reviewList = document.querySelector("#admin-review-list");
const reviewFilter = document.querySelector("#review-filter");
const reviewsMessage = document.querySelector("#reviews-message");
let adminReviews = [];

const reviewLink = new URL("review.html", location.href).href;
document.querySelector("#review-link").textContent = reviewLink;
document.querySelector("#copy-review-link").addEventListener("click", async (event) => {
  try { await navigator.clipboard.writeText(reviewLink); event.currentTarget.textContent = "Скопировано"; }
  catch { prompt("Скопируйте ссылку:", reviewLink); }
});

async function loadReviews() {
  const fields = "id,name,country,tour,trip_month,rating,text,contact,lang,status,created_at";
  let { data, error } = await client.from("reviews").select(`${fields},photos`).order("created_at", { ascending: false });
  // Колонки photos нет, пока не запущен supabase-review-photos.sql.
  if (error) ({ data, error } = await client.from("reviews").select(fields).order("created_at", { ascending: false }));
  if (error) {
    reviewsMessage.textContent = "Чтобы принимать отзывы, выполните файл supabase-reviews.sql в Supabase → SQL Editor и обновите страницу.";
    return;
  }
  reviewsMessage.textContent = "";
  adminReviews = data || [];
  const pending = adminReviews.filter((item) => item.status === "pending").length;
  const badge = document.querySelector("#reviews-badge");
  badge.textContent = pending;
  badge.hidden = !pending;
  renderAdminReviews();
}

function renderAdminReviews() {
  reviewList.replaceChildren();
  const visible = adminReviews.filter((item) => reviewFilter.value === "all" || item.status === reviewFilter.value);
  if (!visible.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = reviewFilter.value === "pending" ? "Новых отзывов нет." : "Здесь пока пусто.";
    reviewList.append(empty);
    return;
  }
  for (const item of visible) {
    const card = document.createElement("article");
    card.className = "request";
    const content = document.createElement("div");
    const title = document.createElement("h2");
    title.textContent = item.name;
    const status = document.createElement("span");
    status.className = `review-status ${item.status}`;
    status.textContent = REVIEW_STATUS[item.status] || item.status;
    title.append(status);
    const stars = document.createElement("div");
    stars.className = "review-stars";
    stars.textContent = "★".repeat(item.rating) + "☆".repeat(5 - item.rating);
    const date = document.createElement("time");
    date.dateTime = item.created_at;
    date.textContent = new Date(item.created_at).toLocaleString("ru-RU");
    content.append(title, stars, date);
    const lines = [
      ["Тур", item.tour], ["Когда ездили", item.trip_month], ["Страна", item.country],
      ["Контакт (не публикуется)", item.contact], ["Язык сайта", LANG_NAMES[item.lang] || item.lang], ["Отзыв", item.text]
    ];
    for (const [label, value] of lines) {
      if (!value) continue;
      const paragraph = document.createElement("p");
      paragraph.textContent = `${label}: ${value}`;
      content.append(paragraph);
    }
    const photos = (item.photos || []).filter((url) => /\/review-photos\/[0-9a-f-]{36}\.jpg$/.test(url));
    if (photos.length) {
      const strip = document.createElement("div");
      strip.className = "admin-review-photos";
      for (const url of photos) {
        const link = Object.assign(document.createElement("a"), { href: url, target: "_blank", rel: "noopener" });
        const image = Object.assign(document.createElement("img"), { src: url, alt: "Фото из отзыва", loading: "lazy" });
        link.append(image);
        strip.append(link);
      }
      content.append(strip);
    }
    const actions = document.createElement("div");
    actions.className = "request-actions";
    const button = (text, className, handler) => {
      const node = Object.assign(document.createElement("button"), { type: "button", textContent: text, className });
      node.addEventListener("click", handler);
      return node;
    };
    const setStatus = async (value) => {
      const { error } = await client.from("reviews").update({ status: value }).eq("id", item.id);
      if (error) alert("Не удалось изменить отзыв. Войдите заново.");
      else await loadReviews();
    };
    if (item.status !== "published") actions.append(button("Опубликовать", "publish", () => setStatus("published")));
    if (item.status !== "hidden") actions.append(button("Скрыть", "", () => setStatus("hidden")));
    actions.append(button("Удалить", "", async () => {
      if (!confirm("Удалить отзыв навсегда? Фото к нему тоже удалятся.")) return;
      const files = photos.map((url) => url.split("/review-photos/")[1]).filter(Boolean);
      if (files.length) await client.storage.from("review-photos").remove(files);
      const { error } = await client.from("reviews").delete().eq("id", item.id);
      if (error) alert("Не удалось удалить отзыв.");
      else await loadReviews();
    }));
    card.append(content, actions);
    reviewList.append(card);
  }
}
reviewFilter.addEventListener("change", renderAdminReviews);
