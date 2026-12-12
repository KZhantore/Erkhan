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
  document.querySelector("#auth-message").textContent = error ? "Не удалось войти. Проверьте email, пароль и доступ администратора." : "";
  if (!error) {
    showSignedIn(true);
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
      loadRequests();
    }
  });
}
