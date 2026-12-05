// When served by FastAPI (/app), talk to the same origin; otherwise assume the dev server.
const API = location.protocol.startsWith("http") && location.pathname.startsWith("/app")
  ? ""
  : "http://localhost:8001";

const TOKEN_KEY = "backlog.token";
const LABELS = { not_yet: "Backlog", playing: "Playing", played: "Finished" };

const state = { games: [], filter: "all", authMode: "login" };

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- API ----------
async function api(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = localStorage.getItem(TOKEN_KEY);
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(API + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Can't reach the server. Is it running?");
  }

  if (res.status === 401 && auth) {
    signOut("Your session expired. Sign in again.");
    throw new Error("Unauthorized");
  }
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${res.status})`);
  }
  return data;
}

// ---------- Toasts ----------
function toast(msg, type = "") {
  const el = document.createElement("div");
  el.className = `toast ${type}`;
  el.textContent = msg;
  $("#toasts").append(el);
  setTimeout(() => {
    el.style.transition = "opacity .3s";
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 300);
  }, 3200);
}

// ---------- Auth ----------
function setAuthMode(mode) {
  state.authMode = mode;
  $$(".auth-tabs .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
  $("#auth-submit").textContent = mode === "login" ? "Sign in" : "Create account";
  $("#auth-form [name=password]").autocomplete = mode === "login" ? "current-password" : "new-password";
  setAuthMsg("");
}

function setAuthMsg(text, type = "") {
  const el = $("#auth-msg");
  el.textContent = text;
  el.className = `form-msg ${type}`;
}

async function login(email, password) {
  const data = await api("/auth/login", { method: "POST", body: { email, password }, auth: false });
  localStorage.setItem(TOKEN_KEY, data.access_token);
}

async function handleAuth(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const email = form.email.value.trim();
  const password = form.password.value;
  const btn = $("#auth-submit");
  btn.disabled = true;
  setAuthMsg("");

  try {
    if (state.authMode === "signup") {
      await api("/auth/signup", { method: "POST", body: { email, password }, auth: false });
      try {
        await login(email, password);
      } catch {
        setAuthMode("login");
        setAuthMsg("Account created. Confirm your email, then sign in.", "ok");
        return;
      }
    } else {
      await login(email, password);
    }
    form.reset();
    showApp();
  } catch (err) {
    setAuthMsg(err.message, "error");
  } finally {
    btn.disabled = false;
  }
}

function signOut(msg) {
  localStorage.removeItem(TOKEN_KEY);
  state.games = [];
  $("#app-view").hidden = true;
  $("#auth-view").hidden = false;
  $("#guidance").hidden = true;
  setAuthMode("login");
  if (msg) setAuthMsg(msg, "error");
}

// ---------- Games ----------
async function loadGames() {
  $("#grid").innerHTML = '<div class="skeleton"></div>'.repeat(3);
  $("#empty").hidden = true;
  try {
    state.games = await api("/games");
    render();
  } catch (err) {
    $("#grid").innerHTML = "";
    if (err.message !== "Unauthorized") toast(err.message, "error");
  }
}

function render() {
  const counts = { all: state.games.length, not_yet: 0, playing: 0, played: 0 };
  state.games.forEach((g) => counts[g.status]++);
  $$("[data-count]").forEach((el) => (el.textContent = counts[el.dataset.count]));

  const parts = [];
  if (counts.playing) parts.push(`${counts.playing} in progress`);
  if (counts.not_yet) parts.push(`${counts.not_yet} waiting`);
  if (counts.played) parts.push(`${counts.played} finished`);
  $("#summary").textContent = parts.length ? parts.join(" · ") : "An empty road ahead.";

  const order = { playing: 0, not_yet: 1, played: 2 };
  const list = state.games
    .filter((g) => state.filter === "all" || g.status === state.filter)
    .sort((a, b) => order[a.status] - order[b.status] || b.id - a.id);

  const grid = $("#grid");
  grid.innerHTML = "";
  list.forEach((g, i) => grid.append(makeCard(g, i)));

  const empty = $("#empty");
  empty.hidden = list.length > 0;
  if (!list.length) {
    $(".empty-title", empty).textContent = state.games.length ? `No ${LABELS[state.filter].toLowerCase()} games` : "Nothing here yet";
    $(".muted", empty).textContent = state.games.length ? "Try another filter." : "Add a game above to begin.";
  }
}

function makeCard(game, i) {
  const node = $("#card-tpl").content.firstElementChild.cloneNode(true);
  node.dataset.id = game.id;
  node.style.animationDelay = `${Math.min(i, 10) * 30}ms`;

  const cover = $(".cover", node);
  const img = $("img", node);
  $(".cover-fallback", node).textContent = game.title.trim().charAt(0).toUpperCase();
  if (game.cover_url) {
    img.src = game.cover_url;
    img.onload = () => cover.classList.add("has-img");
    img.onerror = () => img.remove();
  } else {
    img.remove();
  }

  $(".card-title", node).textContent = game.title;

  const meta = [];
  if (game.genre) meta.push(game.genre);
  if (game.rating) meta.push(`${Number(game.rating).toFixed(1)} / 5`);
  const metaEl = $(".card-meta", node);
  metaEl.innerHTML = "";
  if (meta.length) {
    meta.forEach((m, idx) => {
      if (idx) metaEl.append(Object.assign(document.createElement("span"), { className: "dot", textContent: "•" }));
      metaEl.append(document.createTextNode(m));
    });
  } else {
    metaEl.textContent = "No details found";
  }

  $$(".status .seg-btn", node).forEach((b) => {
    b.classList.toggle("active", b.dataset.status === game.status);
    b.addEventListener("click", () => updateStatus(game, b.dataset.status, node));
  });

  const del = $(".del", node);
  let armed = null;
  del.addEventListener("click", () => {
    if (!armed) {
      del.classList.add("confirm");
      del.textContent = "Remove?";
      armed = setTimeout(() => {
        armed = null;
        del.classList.remove("confirm");
        del.innerHTML = $("#card-tpl").content.querySelector(".del").innerHTML;
      }, 2500);
      return;
    }
    clearTimeout(armed);
    removeGame(game, node);
  });

  return node;
}

async function addGame(e) {
  e.preventDefault();
  const input = $("#add-input");
  const title = input.value.trim();
  if (!title) return input.focus();

  const btn = $("#add-btn");
  btn.disabled = true;
  btn.textContent = "Adding…";
  try {
    const game = await api("/games", { method: "POST", body: { title } });
    state.games.push(game);
    input.value = "";
    if (state.filter !== "all" && state.filter !== "not_yet") setFilter("all");
    else render();
    toast(`${game.title} added to your backlog`);
  } catch (err) {
    if (err.message !== "Unauthorized") toast(err.message, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Add";
  }
}

async function updateStatus(game, status, node) {
  if (game.status === status) return;
  node.classList.add("busy");
  try {
    const updated = await api(`/games/${game.id}`, { method: "PUT", body: { status } });
    Object.assign(game, updated);
    render();
  } catch (err) {
    node.classList.remove("busy");
    if (err.message !== "Unauthorized") toast(err.message, "error");
  }
}

async function removeGame(game, node) {
  node.classList.add("busy");
  try {
    await api(`/games/${game.id}`, { method: "DELETE" });
    state.games = state.games.filter((g) => g.id !== game.id);
    render();
  } catch (err) {
    node.classList.remove("busy");
    if (err.message !== "Unauthorized") toast(err.message, "error");
  }
}

function setFilter(filter) {
  state.filter = filter;
  $$("#filters .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.filter === filter));
  render();
}

// ---------- Suggestion ----------
async function suggest() {
  const panel = $("#guidance");
  const body = $("#guidance-body");
  const btn = $("#suggest-btn");
  panel.hidden = false;
  body.innerHTML = '<div class="pulse"><span></span><span></span><span></span></div>';
  btn.disabled = true;

  try {
    const pick = await api("/games/suggest");
    body.innerHTML = "";
    const h = document.createElement("h2");
    h.textContent = pick.title;
    const p = document.createElement("p");
    p.className = "reason";
    p.textContent = pick.reason;
    body.append(h, p);
  } catch (err) {
    if (err.message === "Unauthorized") return;
    body.innerHTML = "";
    const p = document.createElement("p");
    p.className = "reason";
    p.textContent = err.message;
    body.append(p);
  } finally {
    btn.disabled = false;
  }
}

// ---------- Boot ----------
function showApp() {
  $("#auth-view").hidden = true;
  $("#app-view").hidden = false;
  loadGames();
}

$$(".auth-tabs .seg-btn").forEach((b) => b.addEventListener("click", () => setAuthMode(b.dataset.mode)));
$("#auth-form").addEventListener("submit", handleAuth);
$("#logout").addEventListener("click", () => signOut());
$("#add-form").addEventListener("submit", addGame);
$("#suggest-btn").addEventListener("click", suggest);
$("#guidance-close").addEventListener("click", () => ($("#guidance").hidden = true));
$$("#filters .seg-btn").forEach((b) => b.addEventListener("click", () => setFilter(b.dataset.filter)));

if (localStorage.getItem(TOKEN_KEY)) showApp();
else $("#auth-view").hidden = false;
