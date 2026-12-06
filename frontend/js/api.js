// Data access. Accounts talk to the FastAPI backend; guests keep their library in this browser.

const BASE = location.protocol.startsWith("http") && location.pathname.startsWith("/app")
  ? ""
  : "http://localhost:8001";

const SESSION_KEY = "tr.session";
const GUEST_KEY = "tr.guest.library";

export class Unauthorized extends Error {}

export const session = {
  get() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; }
  },
  set(value) { localStorage.setItem(SESSION_KEY, JSON.stringify(value)); },
  clear() { localStorage.removeItem(SESSION_KEY); },
};

export async function request(path, { method = "GET", body, auth = true } = {}) {
  const headers = { "Content-Type": "application/json" };
  const s = session.get();
  if (auth && s?.token) headers.Authorization = `Bearer ${s.token}`;

  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("The server cannot be reached. Is it running?");
  }
  if (res.status === 401 && auth) throw new Unauthorized("Your session has faded. Sign in again.");
  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = data?.detail;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${res.status})`);
  }
  return data;
}

// ---------- auth ----------
export async function signIn(email, password) {
  const data = await request("/auth/login", { method: "POST", body: { email, password }, auth: false });
  session.set({ mode: "account", token: data.access_token, email });
}

export async function signUp(email, password) {
  await request("/auth/signup", { method: "POST", body: { email, password }, auth: false });
  try {
    await signIn(email, password);
    return true;
  } catch {
    return false; // account created, but email confirmation is required first
  }
}

export function enterAsGuest() {
  session.set({ mode: "guest" });
}

// ---------- public helpers ----------
export const lookup = (q) => request(`/lookup?q=${encodeURIComponent(q)}`, { auth: false });
export const showcase = () => request("/showcase", { auth: false });

// ---------- stores ----------
const accountStore = {
  list: () => request("/games"),
  add: (title) => request("/games", { method: "POST", body: { title } }),
  setStatus: (id, status) => request(`/games/${id}`, { method: "PUT", body: { status } }),
  remove: (id) => request(`/games/${id}`, { method: "DELETE" }),
  suggest: (exclude = []) => request(`/games/suggest?${exclude.map((t) => `exclude=${encodeURIComponent(t)}`).join("&")}`),
};

const readGuest = () => {
  try { return JSON.parse(localStorage.getItem(GUEST_KEY)) || []; } catch { return []; }
};
const writeGuest = (list) => localStorage.setItem(GUEST_KEY, JSON.stringify(list));

const guestStore = {
  async list() { return readGuest(); },
  async add(title, meta) {
    if (!meta) {
      // Mirror the backend: use the closest archive match for a typed title.
      meta = (await lookup(title).catch(() => []))[0] || null;
    }
    const list = readGuest();
    const game = {
      id: Math.max(0, ...list.map((g) => g.id)) + 1,
      title,
      status: "not_yet",
      cover_url: meta?.cover_url ?? null,
      genre: meta?.genre ?? null,
      rating: meta?.rating ?? null,
    };
    list.push(game);
    writeGuest(list);
    return game;
  },
  async setStatus(id, status) {
    const list = readGuest();
    const game = list.find((g) => g.id === id);
    if (!game) throw new Error("That game is no longer in your inventory");
    game.status = status;
    writeGuest(list);
    return { ...game };
  },
  async remove(id) {
    writeGuest(readGuest().filter((g) => g.id !== id));
  },
  async suggest(exclude = []) {
    const games = readGuest().filter((g) => g.status === "not_yet").map(({ title, genre }) => ({ title, genre }));
    return request("/oracle", { method: "POST", body: { games, exclude }, auth: false });
  },
  erase() { localStorage.removeItem(GUEST_KEY); },
};

export const store = () => (session.get()?.mode === "guest" ? guestStore : accountStore);
export const eraseGuest = () => guestStore.erase();
