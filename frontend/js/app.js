import { session, signIn, signUp, enterAsGuest, lookup, showcase, store, eraseGuest, Unauthorized } from "./api.js";
import { sfx } from "./sfx.js";
import { fx } from "./fx.js";

/* =========================================================
   Constants
   ========================================================= */
const STATUS = {
  not_yet: { label: "Awaiting", headline: "Awaiting your hand", cls: "st-wait" },
  playing: { label: "Underway", headline: "Journey underway", cls: "st-play" },
  played: { label: "Conquered", headline: "Journey conquered", cls: "st-done" },
};
const ORDER = { playing: 0, not_yet: 1, played: 2 };

const FLAVOR = {
  not_yet: [
    "Acquired, yet never begun. It waits in the dark, patient as stone.",
    "A road not yet walked. The fog at its threshold has not stirred.",
    "Unopened, though not forgotten. Some journeys are earned by waiting.",
  ],
  playing: [
    "A journey underway. Do not let the flame gutter out.",
    "Steps taken, but the end lies far beyond the fog.",
    "Half-told and still unfolding. Rest when you must, but return.",
  ],
  played: [
    "Conquered. Its trials endured, its secrets laid bare.",
    "Seen through to the very last. The memory lingers like a warm ember.",
    "An ending earned. Few who begin ever reach this far.",
  ],
};

const I = (d, extra = "") => `<svg viewBox="0 0 24 24" class="ico" aria-hidden="true" ${extra}>${d}</svg>`;
const ICON = {
  grace: I('<path d="M12 3.5c1.6 3 4.8 5.1 4.8 9.1a4.8 4.8 0 0 1-9.6 0c0-2.6 1.7-4 2.4-6 .9 1.2 1.3 2.4 1.2 3.9 1.4-1.3 1.6-4 1.2-7z"/><path d="M5 20.5h14"/>'),
  inventory: I('<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>'),
  chronicle: I('<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z"/><path d="M12 6.5V19"/>'),
  oracle: I('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r=".6" class="f"/>'),
  system: I('<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>'),
  all: I('<path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8l4 4-4 4-4-4z"/>'),
  playing: I('<path d="M19 5l-9.5 9.5M19 5h-3.6M19 5v3.6M7.2 11.8l5 5M5.6 15.6l2.8 2.8M3.8 20.2l2.6-2.6"/>'),
  not_yet: I('<path d="M7 3h10M7 21h10M8 3c0 4.5 4 6 4 9s-4 4.5-4 9M16 3c0 4.5-4 6-4 9s4 4.5 4 9"/>'),
  played: I('<path d="M4 18.5h16M5.2 18.5 4 8.5l4.8 3.8L12 6l3.2 6.3L20 8.5l-1.2 10"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  back: I('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
  discard: I('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>'),
  door: I('<path d="M6 21V4.5L15 3v18M15 5h3v16M3 21h18"/><circle cx="12.5" cy="12.5" r=".7" class="f"/>'),
  eye: I('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  key: I('<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v3M21 12v2"/>'),
  scroll: I('<path d="M7 4h11a2 2 0 0 1 0 4h-1v10a2 2 0 0 1-2 2H6a2 2 0 0 1 0-4h1z"/><path d="M10 9h4M10 12.5h4"/>'),
};

const TABS = [
  { id: "grace", label: "Site of Grace", icon: ICON.grace },
  { id: "inventory", label: "Inventory", icon: ICON.inventory },
  { id: "chronicle", label: "Chronicle", icon: ICON.chronicle },
  { id: "oracle", label: "Oracle", icon: ICON.oracle },
  { id: "system", label: "System", icon: ICON.system },
];

const CATEGORIES = [
  { id: "all", label: "All Journeys", icon: ICON.all },
  { id: "playing", label: "Underway", icon: ICON.playing },
  { id: "not_yet", label: "Awaiting", icon: ICON.not_yet },
  { id: "played", label: "Conquered", icon: ICON.played },
];
const SORTS = [
  { id: "recent", label: "Recently acquired" },
  { id: "name", label: "By name" },
  { id: "rating", label: "By acclaim" },
];

/* =========================================================
   State & settings
   ========================================================= */
const SETTINGS_KEY = "tr.settings";
const reducedPref = matchMedia("(prefers-reduced-motion: reduce)").matches;
const settings = Object.assign(
  { sound: true, embers: true, motion: reducedPref ? "reduced" : "full" },
  JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"),
);

const state = {
  games: [],
  loaded: false,
  route: "grace",
  featuredId: null,
  inv: { filter: "all", q: "", sort: "recent", selectedId: null },
  runes: 0,
  oracle: { phase: "idle", pick: null, error: null },
};

/* =========================================================
   DOM helpers
   ========================================================= */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "style" && typeof v === "object") {
      for (const [prop, val] of Object.entries(v)) {
        if (prop.startsWith("--")) el.style.setProperty(prop, val);
        else el.style[prop] = val;
      }
    }
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
const frag = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const motionOn = () => settings.motion === "full";

/* =========================================================
   Game helpers
   ========================================================= */
const hash = (s) => {
  let n = 2166136261;
  for (const ch of s) n = Math.imul(n ^ ch.charCodeAt(0), 16777619) >>> 0;
  return n;
};
const flavor = (g) => FLAVOR[g.status][hash(g.title) % 3];
const runeValue = (g) => Math.round(((g.rating || 3) * 1000 + (hash(g.title) % 9) * 117) / 10) * 10;
const totalRunes = () => state.games.filter((g) => g.status === "played").reduce((n, g) => n + runeValue(g), 0);
const fmt = (n) => n.toLocaleString("en-US");
const byId = (id) => state.games.find((g) => g.id === id);

function sortedGames(list = state.games, sort = "status") {
  const arr = [...list];
  if (sort === "name") return arr.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "rating") return arr.sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.id - a.id);
  if (sort === "recent") return arr.sort((a, b) => b.id - a.id);
  return arr.sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.id - a.id);
}

// RAWG serves resized images only at these widths; anything else redirects to full size.
const RAWG_WIDTHS = [200, 420, 640, 1280, 1920];
function resized(url, width) {
  if (!url) return null;
  if (!url.includes("media.rawg.io/media/") || url.includes("/resize/")) return url;
  const w = RAWG_WIDTHS.find((n) => n >= width) || 1920;
  return url.replace("/media/", `/media/resize/${w}/-/`);
}

function artGradient(title) {
  const x = hash(title) % 360;
  return `radial-gradient(120% 90% at 30% 15%, hsl(${x} 28% 26%), transparent 60%), linear-gradient(160deg, hsl(${x} 22% 14%), hsl(${(x + 30) % 360} 25% 6%))`;
}

// Cover image with a fallback "relic" when there is no art or it fails to load.
function cover(game, width = 400) {
  const fallback = () =>
    h("div", { class: "relic", style: { background: artGradient(game.title) } },
      h("span", {}, game.title.trim().charAt(0).toUpperCase()));
  if (!game.cover_url) return fallback();
  const img = h("img", { alt: "", loading: "lazy", decoding: "async", draggable: false, src: resized(game.cover_url, width) });
  img.addEventListener("load", () => img.classList.add("loaded"));
  img.addEventListener("error", () => {
    if (img.dataset.retry) return img.replaceWith(fallback());
    img.dataset.retry = "1";
    img.src = game.cover_url;
  });
  return img;
}

function diamonds(rating) {
  const wrap = h("span", { class: "diamonds", "aria-label": `Rated ${rating} of 5` });
  for (let i = 1; i <= 5; i++) {
    const cls = rating >= i - 0.25 ? "on" : rating >= i - 0.75 ? "half" : "";
    wrap.append(h("i", { class: cls }));
  }
  return wrap;
}

const statusTag = (status) =>
  h("span", { class: `st ${STATUS[status].cls}` }, frag(ICON[status]), STATUS[status].label);

/* =========================================================
   Settings application
   ========================================================= */
function applySettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  document.documentElement.dataset.motion = settings.motion;
  sfx.setEnabled(settings.sound);
  fx.setEnabled(settings.embers && motionOn());
}

/* =========================================================
   Focus navigation (keyboard / controller-style)
   ========================================================= */
let quiet = false;
function focusQuiet(el) {
  if (!el) return;
  quiet = true;
  el.focus({ preventScroll: false });
  quiet = false;
}

function scopeRoot() {
  const d = $("#dialogs").lastElementChild;
  if (d) return d;
  if (!$("#app").hidden) return $("#app");
  return $("#title-screen");
}

const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
const navItems = (root = scopeRoot()) => $$("[data-nav]", root).filter((el) => !el.disabled && visible(el));

function moveFocus(dir) {
  const items = navItems();
  if (!items.length) return;
  const cur = document.activeElement;
  if (!cur || cur === document.body || !scopeRoot().contains(cur)) {
    (items.find((el) => el.matches(".is-primary")) || items[0]).focus();
    return;
  }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const e = el.getBoundingClientRect();
    const ex = e.left + e.width / 2, ey = e.top + e.height / 2;
    const dx = ex - cx, dy = ey - cy;
    const primary = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy;
    if (primary <= 2) continue;
    const secondary = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
    const score = primary + secondary * 2.2;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) best.focus();
}

document.addEventListener("focusin", (e) => {
  if (!quiet && e.target.matches?.("[data-nav]")) sfx.move();
});

document.addEventListener("pointerover", (e) => {
  if (e.pointerType && e.pointerType !== "mouse") return;
  const el = e.target.closest?.("[data-nav]");
  // Slots select on focus, so hovering them must not steal the selection.
  if (!el || el === document.activeElement || el.disabled || el.matches("input, .slot")) return;
  if (!scopeRoot().contains(el)) return;
  el.focus({ preventScroll: true });
});

document.addEventListener("click", (e) => {
  const el = e.target.closest?.("[data-nav]");
  if (el && !el.matches("input") && !el.hasAttribute("data-silent")) sfx.select();
}, true);

/* =========================================================
   Curtain transitions
   ========================================================= */
async function curtain(fn, { color = "black", hold = 120 } = {}) {
  const c = $("#curtain");
  c.dataset.color = color;
  c.classList.add("on");
  await wait(motionOn() ? 520 : 60);
  await fn();
  await wait(hold);
  c.classList.remove("on");
}

/* =========================================================
   TITLE SCREEN
   ========================================================= */
let titlePhase = "press";
let showcaseTimer = null;

function splitWordmark() {
  const el = $("#wordmark");
  const text = el.textContent;
  el.textContent = "";
  [...text].forEach((ch, i) => {
    el.append(h("span", { class: ch === " " ? "gap" : "", style: { "--i": i } }, ch === " " ? " " : ch));
  });
}

async function startShowcase() {
  let art = [];
  try { art = await showcase(); } catch { /* title still works without art */ }
  if (!art.length) return;
  let i = 0, layer = 0;
  const show = () => {
    const a = art[i % art.length];
    const el = $(layer ? "#tb-b" : "#tb-a");
    const other = $(layer ? "#tb-a" : "#tb-b");
    const img = new Image();
    img.onload = () => {
      el.style.backgroundImage = `url("${img.src}")`;
      el.classList.remove("show");
      void el.offsetWidth;
      el.classList.add("show");
      other.classList.remove("show");
    };
    img.src = resized(a.cover_url, 1920);
    i++;
    layer ^= 1;
  };
  show();
  clearInterval(showcaseTimer);
  showcaseTimer = setInterval(() => { if (!$("#title-screen").hidden) show(); }, 9000);
}

function showTitle({ phase = "press", message = "" } = {}) {
  $("#app").hidden = true;
  $("#title-screen").hidden = false;
  document.body.dataset.screen = "title";
  titlePhase = phase;
  $("#title-screen").classList.toggle("awake", phase === "menu");
  $("#press").hidden = phase === "menu";
  $("#title-menu").hidden = phase !== "menu";
  $("#title-msg").textContent = message;
  if (phase === "menu") buildTitleMenu();
  history.replaceState(null, "", location.pathname);
}

function wake() {
  if (titlePhase !== "press") return;
  titlePhase = "menu";
  sfx.unlock();
  sfx.press();
  const r = $(".emblem").getBoundingClientRect();
  fx.burst(r.left + r.width / 2, r.top + r.height / 2, 90);
  $("#title-screen").classList.add("awake", "flash");
  setTimeout(() => $("#title-screen").classList.remove("flash"), 900);
  $("#press").hidden = true;
  $("#title-menu").hidden = false;
  buildTitleMenu();
}

function buildTitleMenu() {
  const menu = $("#title-menu");
  const s = session.get();
  const items = [];
  if (s) {
    const who = s.mode === "guest" ? "as Guest" : s.email;
    items.push(["Continue", `Resume ${who}`, () => enterApp()]);
  }
  items.push(
    ["Sign In", "Return with your account", () => authDialog("signin")],
    ["Create Account", "Begin a new ledger", () => authDialog("signup")],
    ["Enter as Guest", "No account. Saved in this browser", () => { enterAsGuest(); enterApp(); }],
  );
  menu.replaceChildren(...items.map(([label, sub, fn], i) =>
    h("button", { class: `tmi${i === 0 ? " is-primary" : ""}`, "data-nav": true, style: { "--i": i }, onclick: fn },
      h("span", { class: "tmi-label" }, label),
      h("span", { class: "tmi-sub" }, sub))));
  setTimeout(() => focusQuiet(menu.querySelector(".tmi")), 60);
}

function authDialog(mode) {
  const signup = mode === "signup";
  const msg = h("p", { class: "form-msg", role: "status" });
  const email = h("input", { type: "email", name: "email", required: true, autocomplete: "email", placeholder: " ", "data-nav": true });
  const password = h("input", { type: "password", name: "password", required: true, minLength: 6, autocomplete: signup ? "new-password" : "current-password", placeholder: " ", "data-nav": true });
  const submit = h("button", { type: "submit", class: "mi is-primary", "data-nav": true },
    h("span", { class: "mi-text" }, signup ? "Create Account" : "Sign In"), h("kbd", { class: "key" }, "Enter"));

  const form = h("form", { class: "auth-form", novalidate: true },
    h("label", { class: "line-field" }, email, h("span", {}, "Email")),
    h("label", { class: "line-field" }, password, h("span", {}, "Password")),
    msg,
    h("div", { class: "menu" },
      submit,
      h("button", { type: "button", class: "mi", "data-nav": true, onclick: () => dlg.close() },
        h("span", { class: "mi-text" }, "Back"), h("kbd", { class: "key" }, "Esc"))));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!email.value.trim() || password.value.length < 6) {
      msg.className = "form-msg error";
      msg.textContent = password.value && password.value.length < 6 ? "Password needs at least 6 characters." : "Enter your email and password.";
      sfx.error();
      return;
    }
    submit.disabled = true;
    msg.className = "form-msg";
    msg.textContent = signup ? "Inscribing your name…" : "Opening the gate…";
    try {
      if (signup) {
        const ok = await signUp(email.value.trim(), password.value);
        if (!ok) {
          msg.className = "form-msg ok";
          msg.textContent = "Account created. Confirm your email, then sign in.";
          submit.disabled = false;
          return;
        }
      } else {
        await signIn(email.value.trim(), password.value);
      }
      dlg.close(true);
      enterApp();
    } catch (err) {
      msg.className = "form-msg error";
      msg.textContent = err.message;
      sfx.error();
      submit.disabled = false;
    }
  });

  const dlg = openDialog(
    h("div", { class: "dlg-body" },
      h("p", { class: "eyebrow" }, signup ? "A new ledger" : "Return"),
      h("h2", { class: "dlg-title" }, signup ? "Create Account" : "Sign In"),
      h("div", { class: "rule" }),
      form),
    { cls: "dlg-auth" },
  );
  setTimeout(() => focusQuiet(email), 80);
}

/* =========================================================
   APP SHELL
   ========================================================= */
async function enterApp(route) {
  const target = route || routeFromHash() || "grace";
  await curtain(async () => {
    $("#title-screen").hidden = true;
    $("#app").hidden = false;
    document.body.dataset.screen = "app";
    updateWho();
    state.loaded = false;
    state.games = [];
    state.oracle = { phase: "idle", pick: null, error: null };
    updateHud(true);
    if (routeFromHash() !== target) history.replaceState(null, "", `#/${target}`);
    showRoute(target, { instant: true });
  }, { hold: 200 });
  loadGames();
}

function toTitle({ signOut = false, message = "" } = {}) {
  if (signOut) session.clear();
  closeAllDialogs();
  fx.release();
  curtain(async () => showTitle({ phase: "menu", message }));
}

function handleError(err) {
  if (err instanceof Unauthorized) {
    toTitle({ signOut: true, message: err.message });
    return;
  }
  sfx.error();
  notice({ title: "Something went wrong", sub: err.message, tone: "error" });
}

function updateWho() {
  const s = session.get();
  const who = $("#who");
  who.replaceChildren(frag(ICON.user), h("span", {}, s?.mode === "guest" ? "Guest" : (s?.email || "").split("@")[0]));
  who.title = s?.mode === "guest" ? "Guest session" : s?.email || "";
  who.onclick = () => go("system");
}

function buildTabs() {
  $("#tab-row").replaceChildren(...TABS.map((t, i) =>
    h("button", { class: "tab", "data-nav": true, "data-silent": true, "data-tab": t.id, "aria-label": t.label, title: `${t.label} (${i + 1})`, html: t.icon, onclick: () => go(t.id) })));
}

const routeFromHash = () => {
  const r = location.hash.replace(/^#\/?/, "");
  return TABS.some((t) => t.id === r) ? r : null;
};

function go(route) {
  if (route === state.route && routeFromHash() === route) return;
  location.hash = `#/${route}`;
}

window.addEventListener("hashchange", () => {
  if ($("#app").hidden) return;
  const r = routeFromHash();
  if (r && r !== state.route) showRoute(r);
});

function cycleTab(step) {
  const i = TABS.findIndex((t) => t.id === state.route);
  go(TABS[(i + step + TABS.length) % TABS.length].id);
}

const PAGES = {};
let pageToken = 0;

async function showRoute(route, { instant = false } = {}) {
  const token = ++pageToken;
  const prev = state.route;
  state.route = route;
  document.body.dataset.route = route;
  if (route !== "oracle") fx.release();

  $$(".tab").forEach((t) => {
    const on = t.dataset.tab === route;
    t.classList.toggle("active", on);
    t.setAttribute("aria-current", on ? "page" : "false");
  });
  const tab = TABS.find((t) => t.id === route);
  $("#tab-label").replaceChildren(h("i"), h("span", {}, tab.label), h("i"));
  $("#tab-label").classList.remove("swap");
  void $("#tab-label").offsetWidth;
  $("#tab-label").classList.add("swap");
  document.title = `${tab.label} · Tracker Ring`;
  renderPrompts();

  const page = $("#page");
  if (!instant && prev !== route) {
    sfx.tab();
    page.classList.add("leaving");
    await wait(motionOn() ? 170 : 0);
    if (token !== pageToken) return;
  }
  page.classList.remove("leaving");
  renderPage({ focus: true });
  page.classList.remove("entering");
  void page.offsetWidth;
  page.classList.add("entering");
}

function renderPage({ focus = false } = {}) {
  const page = $("#page");
  const activeKey = document.activeElement?.dataset?.key;
  const scrollers = $$("[data-scroll]", page).map((el) => [el.dataset.scroll, el.scrollTop, el.scrollLeft]);
  page.replaceChildren(PAGES[state.route]());
  scrollers.forEach(([k, t, l]) => {
    const el = $(`[data-scroll="${k}"]`, page);
    if (el) { el.scrollTop = t; el.scrollLeft = l; }
  });
  const keep = activeKey && $(`[data-key="${CSS.escape(activeKey)}"]`, page);
  if (keep) focusQuiet(keep);
  else if (focus && !$("#dialogs").lastElementChild) focusQuiet($(".is-primary", page) || navItems(page)[0]);
}

function refresh() {
  updateHud();
  if (!$("#app").hidden) renderPage();
}

function renderPrompts() {
  const p = (keys, label) => h("span", { class: "prompt" }, ...keys.map((k) => h("kbd", { class: "key" }, k)), h("em", {}, label));
  const list = [p(["Q", "E"], "Menus"), p(["↑", "↓", "←", "→"], "Move"), p(["Enter"], "Select"), p(["N"], "Acquire")];
  if (state.route === "inventory") list.push(p(["/"], "Search"));
  list.push(p(["Esc"], "Back"));
  $("#prompts").replaceChildren(...list);
}

/* ---------- HUD: vitals & runes ---------- */
function updateHud(reset = false) {
  const total = state.games.length;
  const counts = { played: 0, playing: 0, not_yet: 0 };
  state.games.forEach((g) => counts[g.status]++);
  $$(".bar").forEach((bar) => {
    const pct = total ? (counts[bar.dataset.key] / total) * 100 : 0;
    $(".fill", bar).style.width = `${pct}%`;
    $(".lag", bar).style.width = `${pct}%`;
  });
  $("#level").textContent = counts.played;
  $("#bar-legend").replaceChildren(
    h("span", { class: "lg-hp" }, h("b", {}, counts.played), " Conquered"),
    h("span", { class: "lg-fp" }, h("b", {}, counts.playing), " Underway"),
    h("span", { class: "lg-st" }, h("b", {}, counts.not_yet), " Awaiting"),
  );
  setRunes(totalRunes(), reset || !state.loaded);
}

let runeAnim = 0;
function setRunes(value, instant) {
  const el = $("#rune-count");
  const from = state.runes;
  state.runes = value;
  cancelAnimationFrame(runeAnim);
  if (instant || from === value || !motionOn()) {
    el.textContent = fmt(value);
    return;
  }
  if (value > from) {
    const gain = $("#rune-gain");
    gain.textContent = `+${fmt(value - from)}`;
    gain.classList.remove("show");
    void gain.offsetWidth;
    gain.classList.add("show");
    setTimeout(() => sfx.rune(), 500);
  }
  const start = performance.now() + (value > from ? 700 : 0);
  const dur = 1100;
  const tick = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / dur));
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(Math.round(from + (value - from) * eased));
    if (t < 1) runeAnim = requestAnimationFrame(tick);
  };
  runeAnim = requestAnimationFrame(tick);
}

/* ---------- backdrop ---------- */
let bgLayer = 0;
let bgKey = null;
let bgTimer = null;
function setBackdrop(game, delay = 0) {
  clearTimeout(bgTimer);
  bgTimer = setTimeout(() => {
    const key = game ? game.cover_url || `art:${game.title}` : "none";
    if (key === bgKey) return;
    bgKey = key;
    const next = $(bgLayer ? "#bg-a" : "#bg-b");
    const prev = $(bgLayer ? "#bg-b" : "#bg-a");
    bgLayer ^= 1;
    const show = () => {
      next.classList.remove("show");
      void next.offsetWidth;
      next.classList.add("show");
      prev.classList.remove("show");
    };
    if (game?.cover_url) {
      const img = new Image();
      img.onload = () => { if (bgKey === key) { next.style.backgroundImage = `url("${img.src}")`; show(); } };
      img.onerror = () => { if (bgKey === key) { next.style.backgroundImage = artGradient(game.title); show(); } };
      img.src = resized(game.cover_url, 1920);
    } else {
      next.style.backgroundImage = game ? artGradient(game.title) : "none";
      show();
    }
  }, delay);
}

/* =========================================================
   Shared pieces
   ========================================================= */
function menuItem({ label, icon, onclick, primary, danger, key, hint, disabled }) {
  return h("button", {
    class: `mi${primary ? " is-primary" : ""}${danger ? " danger" : ""}`,
    "data-nav": true,
    "data-key": key,
    disabled,
    onclick,
  },
  icon ? h("span", { class: "mi-icon", html: icon }) : null,
  h("span", { class: "mi-text" }, label),
  hint ? h("kbd", { class: "key" }, hint) : null);
}

function gameActions(game, { compact = false } = {}) {
  const k = (s) => `${s}-${game.id}`;
  const items = [];
  if (game.status === "not_yet") {
    items.push(menuItem({ label: "Begin Journey", icon: ICON.playing, primary: true, key: k("begin"), onclick: () => setStatus(game, "playing") }));
    items.push(menuItem({ label: "Mark as Conquered", icon: ICON.played, key: k("conquer"), onclick: () => setStatus(game, "played") }));
  } else if (game.status === "playing") {
    items.push(menuItem({ label: "Mark as Conquered", icon: ICON.played, primary: true, key: k("conquer"), onclick: () => setStatus(game, "played") }));
    items.push(menuItem({ label: "Return to Backlog", icon: ICON.not_yet, key: k("shelve"), onclick: () => setStatus(game, "not_yet") }));
  } else {
    items.push(menuItem({ label: "Revisit Journey", icon: ICON.playing, primary: true, key: k("revisit"), onclick: () => setStatus(game, "playing") }));
    items.push(menuItem({ label: "Return to Backlog", icon: ICON.not_yet, key: k("shelve"), onclick: () => setStatus(game, "not_yet") }));
  }
  items.push(menuItem({ label: compact ? "Discard" : "Discard from Inventory", icon: ICON.discard, danger: true, key: k("discard"), onclick: () => confirmDiscard(game) }));
  return items;
}

function slot(game, { onfocus, onclick, key, selected, primary } = {}) {
  const el = h("button", {
    class: `slot${selected ? " selected" : ""}${primary ? " is-primary" : ""}`,
    "data-nav": true,
    "data-key": key,
    "aria-label": `${game.title}, ${STATUS[game.status].label}`,
    onclick,
    onfocus,
  },
  h("span", { class: "slot-art" }, cover(game, 320)),
  h("i", { class: `slot-mark ${STATUS[game.status].cls}` }));
  return el;
}

/* =========================================================
   PAGE: Site of Grace
   ========================================================= */
PAGES.grace = () => {
  if (!state.loaded) return loadingView();
  const games = sortedGames();
  let game = byId(state.featuredId) || games[0];
  if (game) state.featuredId = game.id;
  setBackdrop(game);

  if (!game) {
    return h("section", { class: "grace empty" },
      h("div", { class: "grace-main" },
        h("p", { class: "eyebrow" }, "The ledger lies empty"),
        h("h2", { class: "display" }, "No journey begun"),
        h("p", { class: "flavor" }, "Every legend begins with a single entry. Name a game you mean to play, and it will be kept here."),
        h("div", { class: "rule" }),
        h("nav", { class: "menu" },
          menuItem({ label: "Acquire a Game", icon: ICON.plus, primary: true, hint: "N", key: "g-add", onclick: openAdd }),
          menuItem({ label: "Open Inventory", icon: ICON.inventory, key: "g-inv", onclick: () => go("inventory") }))));
  }

  const meta = h("div", { class: "meta-line" }, statusTag(game.status));
  if (game.genre) meta.append(h("span", { class: "meta-sep" }), h("span", {}, game.genre));
  if (game.rating) meta.append(h("span", { class: "meta-sep" }), diamonds(game.rating), h("span", { class: "num" }, Number(game.rating).toFixed(1)));

  const path = games.slice(0, 14).map((g) => slot(g, {
    key: `path-${g.id}`,
    selected: g.id === game.id,
    onclick: () => {
      if (state.featuredId === g.id) return;
      state.featuredId = g.id;
      renderPage();
    },
  }));
  if (games.length > 14) {
    path.push(h("button", { class: "slot more", "data-nav": true, onclick: () => go("inventory") }, `+${games.length - 14}`));
  }

  return h("section", { class: "grace" },
    h("div", { class: "grace-main" },
      h("p", { class: "eyebrow" }, STATUS[game.status].headline),
      h("h2", { class: "display" }, game.title),
      meta,
      h("p", { class: "flavor" }, flavor(game)),
      h("div", { class: "rule" }),
      h("nav", { class: "menu" },
        ...gameActions(game),
        h("div", { class: "menu-gap" }),
        menuItem({ label: "Acquire a Game", icon: ICON.plus, hint: "N", key: "g-add", onclick: openAdd }),
        menuItem({ label: "Consult the Oracle", icon: ICON.oracle, key: "g-oracle", onclick: () => go("oracle") }))),
    h("aside", { class: "path" },
      h("p", { class: "eyebrow" }, "Your path"),
      h("div", { class: "path-row", "data-scroll": "path" }, ...path)));
};

function loadingView() {
  return h("section", { class: "loading" }, h("div", { class: "loader" }, h("i"), h("i"), h("i")), h("p", {}, "Gathering your ledger"));
}

/* =========================================================
   PAGE: Inventory
   ========================================================= */
function inventoryList() {
  const { filter, q, sort } = state.inv;
  const query = q.trim().toLowerCase();
  const list = state.games.filter((g) =>
    (filter === "all" || g.status === filter) &&
    (!query || g.title.toLowerCase().includes(query) || (g.genre || "").toLowerCase().includes(query)));
  return sortedGames(list, sort);
}

PAGES.inventory = () => {
  if (!state.loaded) return loadingView();
  const list = inventoryList();
  const inv = state.inv;
  if (!byId(inv.selectedId) || !list.some((g) => g.id === inv.selectedId)) inv.selectedId = list[0]?.id ?? null;

  const cat = CATEGORIES.find((c) => c.id === inv.filter);
  const sort = SORTS.find((s) => s.id === inv.sort);

  const search = h("input", {
    type: "search",
    placeholder: "Search",
    value: inv.q,
    id: "inv-search",
    "data-nav": true,
    "aria-label": "Search inventory",
    oninput: (e) => {
      inv.q = e.target.value;
      renderSlots();
    },
  });

  const head = h("header", { class: "inv-head" },
    h("div", { class: "cat-tabs" }, ...CATEGORIES.map((c) =>
      h("button", {
        class: `cat${c.id === inv.filter ? " active" : ""}`,
        "data-nav": true,
        "data-key": `cat-${c.id}`,
        title: c.label,
        "aria-label": c.label,
        html: c.icon,
        onclick: () => { inv.filter = c.id; renderPage(); },
      }))),
    h("p", { class: "cat-label" }, cat.label),
    h("div", { class: "inv-tools" },
      h("label", { class: "inv-search", html: ICON.search }, search),
      h("button", {
        class: "sorter",
        "data-nav": true,
        "data-key": "sorter",
        onclick: () => {
          const i = SORTS.findIndex((s) => s.id === inv.sort);
          inv.sort = SORTS[(i + 1) % SORTS.length].id;
          renderPage();
        },
      }, h("span", { class: "chev" }, "‹"), h("span", {}, sort.label), h("span", { class: "chev" }, "›"))));

  const grid = h("div", { class: "slots", id: "slots", "data-scroll": "slots" });
  const count = h("span", { id: "inv-count" });

  const root = h("section", { class: "inventory" },
    h("div", { class: "inv-left frame" },
      head,
      h("div", { class: "rule" }),
      grid,
      h("footer", { class: "inv-foot" }, count, h("span", { class: "inv-tip" }, "Empty slots may be filled"))),
    h("div", { class: "inv-detail frame", id: "detail" }));

  function renderSlots() {
    const items = inventoryList();
    if (!items.some((g) => g.id === inv.selectedId)) inv.selectedId = items[0]?.id ?? null;
    const slots = items.map((g) => slot(g, {
      key: `slot-${g.id}`,
      selected: g.id === inv.selectedId,
      primary: g.id === inv.selectedId,
      onfocus: () => select(g.id),
      onclick: (e) => {
        select(g.id);
        // Keyboard "click" (Enter) moves into the action list; mouse clicks just select.
        if (e.detail === 0) focusQuiet($("#detail .is-primary"));
      },
    }));
    const pad = Math.max(24, Math.ceil((items.length + 1) / 12) * 12) - items.length;
    for (let i = 0; i < pad; i++) {
      slots.push(h("button", {
        class: "slot empty",
        "data-nav": true,
        "data-key": `empty-${i}`,
        "aria-label": "Empty slot. Acquire a game",
        onclick: openAdd,
      }, h("span", { class: "slot-plus", html: ICON.plus })));
    }
    grid.replaceChildren(...slots);
    count.replaceChildren(h("b", {}, items.length), ` / ${state.games.length} held`);
    renderDetail();
  }

  function select(id) {
    if (inv.selectedId === id) return;
    inv.selectedId = id;
    $$(".slot.selected", grid).forEach((s) => s.classList.remove("selected"));
    $(`[data-key="slot-${id}"]`, grid)?.classList.add("selected");
    renderDetail();
  }

  function renderDetail() {
    const panel = $("#detail", root) || root.querySelector(".inv-detail");
    const game = byId(inv.selectedId);
    setBackdrop(game, 160);
    if (!game) {
      panel.replaceChildren(
        h("div", { class: "detail-empty" },
          h("div", { class: "detail-sigil", html: ICON.inventory }),
          h("h3", { class: "detail-name" }, state.games.length ? "Nothing found" : "Empty inventory"),
          h("p", { class: "flavor" }, state.games.length ? "No journey here answers to that name." : "An empty slot. Something worth seeking belongs here."),
          h("nav", { class: "menu" }, menuItem({ label: "Acquire a Game", icon: ICON.plus, hint: "N", key: "d-add", onclick: openAdd }))));
      return;
    }
    panel.replaceChildren(
      h("header", { class: "detail-head" },
        h("h3", { class: "detail-name" }, game.title),
        h("p", { class: "detail-type" }, game.genre || "Unknown type")),
      h("div", { class: "detail-art" }, cover(game, 900)),
      h("dl", { class: "stats" },
        h("div", {}, h("dt", {}, "Acclaim"), h("dd", {}, game.rating ? [diamonds(game.rating), h("span", { class: "num" }, Number(game.rating).toFixed(1))] : "Unrated")),
        h("div", {}, h("dt", {}, "State"), h("dd", {}, statusTag(game.status))),
        h("div", {}, h("dt", {}, "Entry"), h("dd", { class: "num" }, `No. ${String(game.id).padStart(3, "0")}`)),
        h("div", {}, h("dt", {}, game.status === "played" ? "Runes earned" : "Runes on conquest"), h("dd", { class: "num" }, fmt(runeValue(game))))),
      h("div", { class: "rule" }),
      h("p", { class: "flavor" }, flavor(game)),
      h("nav", { class: "menu menu-sm" }, ...gameActions(game, { compact: true })));
  }

  renderSlots();
  return root;
};

/* =========================================================
   PAGE: Chronicle
   ========================================================= */
PAGES.chronicle = () => {
  if (!state.loaded) return loadingView();
  const total = state.games.length;
  const c = { played: 0, playing: 0, not_yet: 0 };
  state.games.forEach((g) => c[g.status]++);
  const pct = total ? Math.round((c.played / total) * 100) : 0;
  const rated = state.games.filter((g) => g.rating);
  const avg = rated.length ? rated.reduce((n, g) => n + g.rating, 0) / rated.length : 0;

  const genres = {};
  state.games.forEach((g) => { const k = g.genre || "Uncharted"; genres[k] = (genres[k] || 0) + 1; });
  const genreList = Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const favoured = genreList[0]?.[0] || "None yet";

  // Ring
  const R = 116, C = 2 * Math.PI * R;
  const segs = [["played", "var(--gold)"], ["playing", "var(--fp)"], ["not_yet", "var(--st-dim)"]];
  let offset = 0;
  const arcs = segs.map(([k, color]) => {
    const len = total ? (c[k] / total) * C : 0;
    const gapped = Math.max(0, len - (len > 6 ? 4 : 0));
    const arc = `<circle class="ring-arc" cx="140" cy="140" r="${R}" stroke="${color}" stroke-dasharray="0 ${C}" data-dash="${gapped} ${C}" stroke-dashoffset="${-offset}" />`;
    offset += len;
    return arc;
  }).join("");

  const ring = frag(`
    <svg viewBox="0 0 280 280" class="ring-svg">
      <circle cx="140" cy="140" r="134" class="ring-tick" />
      <circle cx="140" cy="140" r="${R}" class="ring-track" />
      <g transform="rotate(-90 140 140)">${arcs}</g>
      <circle cx="140" cy="140" r="96" class="ring-inner" />
    </svg>`);
  requestAnimationFrame(() => requestAnimationFrame(() =>
    $$(".ring-arc", ring).forEach((a) => a.setAttribute("stroke-dasharray", a.dataset.dash))));

  const stat = (label, value, cls = "") => h("div", { class: `srow ${cls}` }, h("dt", {}, label), h("dd", { class: "num" }, value));

  const best = sortedGames(rated, "rating").slice(0, 4);
  const maxGenre = genreList[0]?.[1] || 1;

  return h("section", { class: "chronicle" },
    h("div", { class: "chron-ring frame" },
      h("p", { class: "eyebrow" }, "The Tracker Ring"),
      h("div", { class: "ring-wrap" }, ring,
        h("div", { class: "ring-center" }, h("span", { class: "ring-pct num", "data-count": pct }, "0"), h("span", { class: "ring-sub" }, "% conquered"))),
      h("ul", { class: "legend" },
        h("li", {}, h("i", { class: "lg-done" }), "Conquered", h("b", { class: "num" }, c.played)),
        h("li", {}, h("i", { class: "lg-play" }), "Underway", h("b", { class: "num" }, c.playing)),
        h("li", {}, h("i", { class: "lg-wait" }), "Awaiting", h("b", { class: "num" }, c.not_yet)))),
    h("div", { class: "chron-stats frame" },
      h("p", { class: "eyebrow" }, "Status"),
      h("dl", { class: "statlist" },
        stat("Level", c.played, "hl"),
        stat("Runes held", fmt(totalRunes()), "hl"),
        stat("Journeys held", total),
        stat("Underway", c.playing),
        stat("Awaiting", c.not_yet),
        stat("Conquered", c.played),
        stat("Mean acclaim", avg ? avg.toFixed(2) : "—"),
        stat("Favoured type", favoured))),
    h("div", { class: "chron-genres frame" },
      h("p", { class: "eyebrow" }, "Types of journey"),
      genreList.length
        ? h("ul", { class: "gbars" }, ...genreList.map(([name, n], i) =>
            h("li", { style: { "--d": `${i * 70}ms` } },
              h("span", { class: "g-name" }, name),
              h("span", { class: "g-bar" }, h("span", { style: { "--w": `${(n / maxGenre) * 100}%` } })),
              h("b", { class: "num" }, n))))
        : h("p", { class: "flavor" }, "No journeys recorded yet.")),
    h("div", { class: "chron-best frame" },
      h("p", { class: "eyebrow" }, "Highest acclaim"),
      best.length
        ? h("ol", { class: "best" }, ...best.map((g, i) =>
            h("li", {},
              h("button", { class: "best-item", "data-nav": true, "data-key": `best-${g.id}`, onclick: () => { state.inv.selectedId = g.id; state.inv.filter = "all"; state.inv.q = ""; go("inventory"); } },
                h("span", { class: "best-rank num" }, ["I", "II", "III", "IV"][i]),
                h("span", { class: "best-art" }, cover(g, 200)),
                h("span", { class: "best-name" }, g.title),
                h("span", { class: "best-score num" }, Number(g.rating).toFixed(1))))))
        : h("p", { class: "flavor" }, "Acclaim is gathered as games are acquired.")));
};

// count-up for the ring percentage
const countObserver = new MutationObserver(() => {
  const el = $(".ring-pct[data-count]:not([data-done])");
  if (!el) return;
  el.dataset.done = "1";
  const to = Number(el.dataset.count);
  if (!motionOn()) { el.textContent = to; return; }
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 1200);
    el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
});

/* =========================================================
   PAGE: Oracle
   ========================================================= */
PAGES.oracle = () => {
  const o = state.oracle;
  const backlog = state.games.filter((g) => g.status === "not_yet");
  const site = h("div", { class: `site${o.phase === "asking" ? " kindled" : ""}${o.phase === "answer" ? " answered" : ""}` },
    h("div", { class: "flame" }, h("i"), h("i"), h("i"), h("i")),
    h("div", { class: "site-ground" }));

  let copy;
  if (o.phase === "asking") {
    copy = h("div", { class: "oracle-copy" },
      h("p", { class: "eyebrow" }, "Resting at grace"),
      h("p", { class: "oracle-line" }, "The oracle listens", h("span", { class: "dots" }, h("i"), h("i"), h("i"))));
    requestAnimationFrame(() => {
      const r = $(".flame", site)?.getBoundingClientRect();
      if (r) fx.gather(r.left + r.width / 2, r.top + r.height * 0.6);
    });
  } else if (o.phase === "answer") {
    const pick = o.pick;
    const match = state.games.find((g) => g.title.trim().toLowerCase() === String(pick.title).trim().toLowerCase());
    copy = h("div", { class: "oracle-answer frame" },
      match ? h("div", { class: "answer-art" }, cover(match, 900)) : null,
      h("div", { class: "answer-body" },
        h("p", { class: "eyebrow" }, "The oracle speaks"),
        h("h2", { class: "answer-title" }, pick.title),
        h("p", { class: "answer-reason" }, pick.reason),
        h("nav", { class: "menu menu-sm" },
          match && match.status !== "playing"
            ? menuItem({ label: "Begin this Journey", icon: ICON.playing, primary: true, key: "o-begin", onclick: () => { state.featuredId = match.id; setStatus(match, "playing"); go("grace"); } })
            : null,
          menuItem({ label: "Ask Again", icon: ICON.oracle, primary: !match || match.status === "playing", key: "o-again", onclick: consultOracle }),
          match ? menuItem({ label: "View in Inventory", icon: ICON.inventory, key: "o-view", onclick: () => { state.inv.selectedId = match.id; state.inv.filter = "all"; state.inv.q = ""; go("inventory"); } }) : null)));
  } else {
    const empty = state.loaded && !backlog.length;
    copy = h("div", { class: "oracle-copy" },
      h("p", { class: "eyebrow" }, "Site of Grace"),
      h("p", { class: "oracle-line" }, empty
        ? "The oracle needs an unplayed game to choose from. Your backlog is empty."
        : "Rest here, and the oracle will name the journey that should come next."),
      o.error ? h("p", { class: "form-msg error" }, o.error) : null,
      h("nav", { class: "menu menu-center" },
        empty
          ? menuItem({ label: "Acquire a Game", icon: ICON.plus, primary: true, hint: "N", key: "o-add", onclick: openAdd })
          : menuItem({ label: o.error ? "Rest Again" : "Rest at Grace", icon: ICON.grace, primary: true, hint: "Enter", key: "o-rest", disabled: !state.loaded, onclick: consultOracle })),
      h("p", { class: "oracle-note" }, `${backlog.length} unplayed ${backlog.length === 1 ? "game" : "games"} await judgement`));
  }

  return h("section", { class: `oracle phase-${o.phase}` }, site, copy);
};

async function consultOracle() {
  if (state.oracle.phase === "asking") return;
  state.oracle = { phase: "asking", pick: null, error: null };
  sfx.open();
  renderPage({ focus: true });
  const started = performance.now();
  try {
    const pick = await store().suggest();
    const left = 1600 - (performance.now() - started);
    if (left > 0) await wait(left); // let the moment breathe
    if (!pick?.title) throw new Error("The oracle's answer was unclear. Ask again.");
    state.oracle = { phase: "answer", pick, error: null };
    sfx.conquer();
  } catch (err) {
    if (err instanceof Unauthorized) return handleError(err);
    state.oracle = { phase: "idle", pick: null, error: err.message };
    sfx.error();
  }
  fx.release();
  if (state.route === "oracle") {
    renderPage({ focus: true });
    if (state.oracle.phase === "answer") {
      const r = $(".oracle-answer")?.getBoundingClientRect();
      if (r) fx.burst(r.left + r.width / 2, r.top + 40, 60);
    }
  }
}

/* =========================================================
   PAGE: System
   ========================================================= */
PAGES.system = () => {
  const s = session.get();
  const guest = s?.mode === "guest";

  const option = (label, key, values, current, onchange) => {
    const idx = values.findIndex((v) => v.value === current);
    const el = h("button", {
      class: "opt",
      "data-nav": true,
      "data-key": `opt-${key}`,
      "data-option": key,
      onclick: () => onchange(values[(idx + 1) % values.length].value),
    },
    h("span", { class: "opt-label" }, label),
    h("span", { class: "opt-val" }, h("span", { class: "chev" }, "‹"), h("span", {}, values[idx].label), h("span", { class: "chev" }, "›")));
    el._step = (dir) => onchange(values[(idx + dir + values.length) % values.length].value);
    return el;
  };
  const onOff = [{ value: true, label: "On" }, { value: false, label: "Off" }];
  const set = (k) => (v) => { settings[k] = v; applySettings(); renderPage(); };

  const keys = [
    [["Q", "E"], "Switch menu"],
    [["1", "–", "5"], "Jump to menu"],
    [["↑", "↓", "←", "→"], "Move selection"],
    [["Enter"], "Confirm"],
    [["Esc"], "Back / close"],
    [["N"], "Acquire a game"],
    [["/"], "Search inventory"],
  ];

  return h("section", { class: "system" },
    h("div", { class: "frame sys-panel" },
      h("p", { class: "eyebrow" }, "Wanderer"),
      h("div", { class: "account" },
        h("div", { class: "account-sigil", html: ICON.user }),
        h("div", {},
          h("h3", {}, guest ? "Guest" : s?.email || "Unknown"),
          h("p", {}, guest
            ? "Wandering without an account. Your inventory is kept in this browser only."
            : "Signed in. Your inventory is kept on the server."))),
      h("div", { class: "rule" }),
      h("p", { class: "eyebrow" }, "Options"),
      h("div", { class: "opts" },
        option("Sound effects", "sound", onOff, settings.sound, set("sound")),
        option("Drifting embers", "embers", onOff, settings.embers, set("embers")),
        option("Motion", "motion", [{ value: "full", label: "Full" }, { value: "reduced", label: "Reduced" }], settings.motion, set("motion"))),
      h("div", { class: "rule" }),
      h("nav", { class: "menu" },
        menuItem({ label: "Return to Title", icon: ICON.door, primary: true, key: "sys-title", onclick: () => toTitle() }),
        guest
          ? menuItem({ label: "Erase Guest Save", icon: ICON.discard, danger: true, key: "sys-erase", onclick: confirmErase })
          : menuItem({ label: "Sign Out", icon: ICON.key, danger: true, key: "sys-out", onclick: () => toTitle({ signOut: true }) }))),
    h("div", { class: "frame sys-keys" },
      h("p", { class: "eyebrow" }, "Controls"),
      h("dl", { class: "keylist" }, ...keys.map(([ks, label]) =>
        h("div", {}, h("dt", {}, ...ks.map((k) => (k === "–" ? h("span", { class: "dash" }, "–") : h("kbd", { class: "key" }, k)))), h("dd", {}, label))))));
};

/* =========================================================
   Dialogs
   ========================================================= */
function openDialog(content, { cls = "", onClose } = {}) {
  const returnFocus = document.activeElement;
  const wrap = h("div", { class: `dialog ${cls}`, role: "dialog", "aria-modal": "true" });
  const api = {
    el: wrap,
    close(silent) {
      if (wrap.classList.contains("closing")) return;
      wrap.classList.add("closing");
      if (!silent) sfx.back();
      onClose?.();
      setTimeout(() => {
        wrap.remove();
        if (returnFocus && document.contains(returnFocus)) focusQuiet(returnFocus);
      }, motionOn() ? 220 : 0);
    },
  };
  wrap._dialog = api;
  wrap.append(h("div", { class: "dialog-scrim", onclick: () => api.close() }), h("div", { class: "dialog-panel frame" }, content));
  $("#dialogs").append(wrap);
  sfx.open();
  return api;
}

function closeTopDialog() {
  const top = $("#dialogs").lastElementChild;
  if (top?._dialog) { top._dialog.close(); return true; }
  return false;
}
function closeAllDialogs() { $$("#dialogs > .dialog").forEach((d) => d._dialog?.close(true)); }

function confirmDialog({ eyebrow, title, text, yes = "Yes", no = "No", danger = false }) {
  return new Promise((resolve) => {
    let answered = false;
    const answer = (v) => { answered = true; resolve(v); dlg.close(v); };
    const yesBtn = menuItem({ label: yes, danger, key: "c-yes", onclick: () => answer(true) });
    const noBtn = menuItem({ label: no, primary: true, key: "c-no", onclick: () => answer(false) });
    const dlg = openDialog(
      h("div", { class: "dlg-body dlg-center" },
        eyebrow ? h("p", { class: "eyebrow" }, eyebrow) : null,
        h("h2", { class: "dlg-title" }, title),
        text ? h("p", { class: "flavor" }, text) : null,
        h("div", { class: "rule" }),
        h("div", { class: "yesno" }, yesBtn, noBtn)),
      { cls: "dlg-confirm", onClose: () => { if (!answered) resolve(false); } });
    setTimeout(() => focusQuiet(noBtn), 60);
  });
}

function openAdd() {
  if ($(".dlg-add")) return;
  let timer = null;
  let seq = 0;
  let results = [];
  const input = h("input", {
    type: "text",
    placeholder: "Elden Ring, Hollow Knight, Lies of P…",
    autocomplete: "off",
    spellcheck: false,
    "data-nav": true,
    "aria-label": "Game title",
  });
  const list = h("div", { class: "results", role: "listbox" });
  const status = h("p", { class: "results-status" }, "Begin typing to search the archive.");

  const draw = (state) => {
    const q = input.value.trim();
    const rows = results.map((r, i) =>
      h("button", { type: "button", class: `result${i === 0 ? " is-primary" : ""}`, "data-nav": true, role: "option", onclick: () => acquire(r.name, r) },
        h("span", { class: "result-art" }, cover({ title: r.name, cover_url: r.cover_url }, 200)),
        h("span", { class: "result-text" },
          h("span", { class: "result-name" }, r.name),
          h("span", { class: "result-sub" }, [r.released, r.genre].filter(Boolean).join(" · ") || "Details unknown")),
        r.rating ? h("span", { class: "result-rating num" }, Number(r.rating).toFixed(1)) : null));
    if (q) {
      rows.push(h("button", { type: "button", class: "result as-typed", "data-nav": true, onclick: () => acquire(q) },
        h("span", { class: "result-art plus", html: ICON.plus }),
        h("span", { class: "result-text" }, h("span", { class: "result-name" }, `Add “${q}” as written`), h("span", { class: "result-sub" }, "Details will be sought automatically"))));
    }
    list.replaceChildren(...rows);
    status.textContent = state === "loading" ? "Searching the archive…" : state === "error" ? "The archive is unreachable. You can still add it as written." : q.length < 2 ? "Begin typing to search the archive." : results.length ? "" : "No match in the archive.";
    status.classList.toggle("busy", state === "loading");
  };

  input.addEventListener("input", () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { results = []; draw(); return; }
    draw("loading");
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const r = await lookup(q);
        if (mine !== seq) return;
        results = r;
        draw();
      } catch {
        if (mine !== seq) return;
        results = [];
        draw("error");
      }
    }, 320);
  });

  const form = h("form", { class: "add-form", onsubmit: (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (!q) return;
    const exact = results.find((r) => r.name.toLowerCase() === q.toLowerCase()) || results[0];
    exact ? acquire(exact.name, exact) : acquire(q);
  } },
  h("label", { class: "add-search", html: ICON.search }, input));

  let busy = false;
  async function acquire(title, meta) {
    if (busy) return;
    busy = true;
    form.classList.add("busy");
    status.textContent = "Acquiring…";
    status.classList.add("busy");
    try {
      const game = await store().add(title, meta);
      state.games.push(game);
      state.featuredId = game.id;
      state.inv.selectedId = game.id;
      state.inv.q = "";
      if (state.inv.filter !== "all" && state.inv.filter !== "not_yet") state.inv.filter = "all";
      dlg.close(true);
      refresh();
      notice({ title: game.title, sub: "Added to your inventory", game, tone: "acquire" });
      sfx.select();
    } catch (err) {
      busy = false;
      form.classList.remove("busy");
      status.classList.remove("busy");
      status.textContent = "";
      handleError(err);
    }
  }

  const dlg = openDialog(
    h("div", { class: "dlg-body" },
      h("p", { class: "eyebrow" }, "Acquire"),
      h("h2", { class: "dlg-title" }, "Name the game you seek"),
      form,
      status,
      list,
      h("div", { class: "dlg-foot" },
        h("span", { class: "prompt" }, h("kbd", { class: "key" }, "↑"), h("kbd", { class: "key" }, "↓"), h("em", {}, "Choose")),
        h("span", { class: "prompt" }, h("kbd", { class: "key" }, "Enter"), h("em", {}, "Acquire")),
        h("span", { class: "prompt" }, h("kbd", { class: "key" }, "Esc"), h("em", {}, "Close")))),
    { cls: "dlg-add" });
  setTimeout(() => focusQuiet(input), 60);
}

async function confirmDiscard(game) {
  const ok = await confirmDialog({
    eyebrow: "Discard",
    title: `Discard ${game.title}?`,
    text: "It will be removed from your inventory. This cannot be undone.",
    yes: "Discard",
    no: "Keep",
    danger: true,
  });
  if (!ok) return;
  try {
    await store().remove(game.id);
    state.games = state.games.filter((g) => g.id !== game.id);
    if (state.featuredId === game.id) state.featuredId = null;
    if (state.inv.selectedId === game.id) state.inv.selectedId = null;
    sfx.forsaken();
    banner("Forsaken", "red");
    refresh();
  } catch (err) {
    handleError(err);
  }
}

async function confirmErase() {
  const ok = await confirmDialog({
    eyebrow: "Erase",
    title: "Erase the guest save?",
    text: "Every game kept in this browser will be lost.",
    yes: "Erase",
    no: "Keep",
    danger: true,
  });
  if (!ok) return;
  eraseGuest();
  state.games = [];
  state.featuredId = null;
  state.inv.selectedId = null;
  sfx.forsaken();
  banner("Memories lost", "red");
  refresh();
}

/* =========================================================
   Notices & banners
   ========================================================= */
function notice({ title, sub, game, tone = "" }) {
  const art = game ? h("span", { class: "notice-art" }, cover(game, 200)) : h("span", { class: "notice-art sigil-art", html: tone === "error" ? ICON.eye : ICON.grace });
  const el = h("div", { class: `notice frame ${tone}` }, art, h("div", { class: "notice-text" }, h("b", {}, title), sub ? h("span", {}, sub) : null));
  $("#notices").append(el);
  while ($("#notices").children.length > 3) $("#notices").firstElementChild.remove();
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 400);
  }, tone === "error" ? 5200 : 3400);
}

let bannerTimer = null;
function banner(text, tone = "gold") {
  const el = $("#banner");
  $("#banner-text").textContent = text;
  el.dataset.tone = tone;
  el.hidden = true;
  void el.offsetWidth;
  el.hidden = false;
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => (el.hidden = true), motionOn() ? 3400 : 1600);
}
$("#banner").addEventListener("click", () => ($("#banner").hidden = true));

/* =========================================================
   Data actions
   ========================================================= */
async function loadGames() {
  try {
    state.games = await store().list();
    state.loaded = true;
    const playing = sortedGames().find((g) => g.status === "playing");
    if (!byId(state.featuredId)) state.featuredId = playing?.id ?? sortedGames()[0]?.id ?? null;
    updateHud(true);
    renderPage({ focus: true });
  } catch (err) {
    state.loaded = true;
    renderPage();
    handleError(err);
  }
}

async function setStatus(game, status) {
  if (game.status === status) return;
  const from = game.status;
  try {
    const updated = await store().setStatus(game.id, status);
    Object.assign(game, updated);
    refresh();
    if (status === "played") {
      sfx.conquer();
      banner("Journey Conquered", "gold");
      fx.burst(innerWidth / 2, innerHeight / 2, 120);
    } else if (status === "playing") {
      notice({ title: game.title, sub: from === "played" ? "Journey revisited" : "Journey begun. May grace guide you", game });
    } else {
      notice({ title: game.title, sub: "Returned to the backlog", game });
    }
  } catch (err) {
    handleError(err);
  }
}

/* =========================================================
   Keyboard
   ========================================================= */
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const onTitle = !$("#title-screen").hidden;
  const dialog = !!$("#dialogs").lastElementChild;
  const typing = e.target.matches?.("input, textarea");

  if (onTitle && titlePhase === "press" && !dialog) {
    if (["Shift", "Tab", "Control", "Alt", "Meta"].includes(e.key)) return;
    e.preventDefault();
    wake();
    return;
  }

  if (e.key === "Escape") {
    if (closeTopDialog()) return;
    if (!$("#banner").hidden) { $("#banner").hidden = true; return; }
    if (typing) { e.target.blur(); return; }
    if (!$("#app").hidden && state.route !== "grace") { sfx.back(); go("grace"); }
    return;
  }

  const dirs = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
  if (dirs[e.key]) {
    if (typing && (e.key === "ArrowLeft" || e.key === "ArrowRight")) return;
    const opt = document.activeElement?.closest?.("[data-option]");
    if (opt && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      opt._step(e.key === "ArrowLeft" ? -1 : 1);
      sfx.move();
      return;
    }
    e.preventDefault();
    moveFocus(dirs[e.key]);
    return;
  }

  if ($("#app").hidden || dialog || typing) return;
  const k = e.key.toLowerCase();
  if (k === "q") cycleTab(-1);
  else if (k === "e") cycleTab(1);
  else if (k === "n") { e.preventDefault(); openAdd(); }
  else if (/^[1-5]$/.test(k)) go(TABS[Number(k) - 1].id);
  else if (k === "/" && state.route === "inventory") { e.preventDefault(); $("#inv-search")?.focus(); }
});

/* =========================================================
   Boot
   ========================================================= */
function boot() {
  fx.start();
  applySettings();
  splitWordmark();
  buildTabs();
  countObserver.observe($("#page"), { childList: true, subtree: true });

  $("#title-screen").addEventListener("pointerdown", (e) => {
    if (titlePhase === "press" && !e.target.closest("button")) wake();
  });

  startShowcase();

  // Returning users who refresh inside the app skip the title screen.
  if (session.get() && routeFromHash()) {
    $("#title-screen").hidden = true;
    enterApp(routeFromHash());
  } else {
    showTitle({ phase: "press" });
  }
  requestAnimationFrame(() => document.body.classList.add("ready"));
}

boot();
