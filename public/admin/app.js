// Shell: session check, hash router, header + bottom tab bar, language switch. One module per screen.
import { get, post, authEvents } from "./api.js";
import { t, getLang, setLang, errorText } from "./i18n.js";
import { esc, $, errorBlock, spinner, resetStores } from "./ui.js";
import { renderLogin } from "./login.js";

const ALL = ["owner", "manager", "uploader"];
// Screens and who may open them (mirrors the server table; the server stays the authority).
const SCREENS = {
  orders: { roles: ["owner", "manager"], load: () => import("./orders.js"), tab: "orders" },
  products: { roles: ALL, load: () => import("./products.js"), tab: "products" },
  stock: { roles: ALL, load: () => import("./stock.js"), tab: "stock" },
  import: { roles: ALL, load: () => import("./import.js"), tab: "stock" },
  settings: { roles: ["owner"], load: () => import("./settings.js"), tab: "settings" },
  users: { roles: ["owner"], load: () => import("./users.js"), tab: "settings" },
  stores: { roles: ["owner"], load: () => import("./stores.js"), tab: "settings" },
};
const TABS = [
  { id: "orders", icon: "M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0" },
  { id: "products", icon: "M2 17h20v3H2zM4 17c0-5 3-9 7-9 2 0 2 3 5 3 3 0 4 2 4 6" },
  { id: "stock", icon: "M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" },
  { id: "settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" },
];

// Non-secret hint that a session probably exists, so a logged-out visitor does not trigger a 401 just by opening the page.
const HINT = "abdellis-admin-session";
const hint = (on) => { try { if (on) localStorage.setItem(HINT, "1"); else localStorage.removeItem(HINT); } catch (e) { /* ignore */ } };
let me = null;
let cleanup = null;
let renderSeq = 0;
const app = $("#app");

function applyLang() {
  const l = getLang();
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
  document.title = "Abdelli’s · " + t("adminTitle");
}

function home() { return me.role === "uploader" ? "#/products" : "#/orders"; }

function parseHash() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  return { name: parts[0] || "", params: parts.slice(1) };
}

export function showLogin(message) {
  me = null;
  hint(false);
  resetStores();
  if (cleanup) { cleanup(); cleanup = null; }
  applyLang();
  renderLogin(app, { message, onLogin: () => { hint(true); boot(true); }, onLang: () => { setLang(getLang() === "ar" ? "fr" : "ar"); showLogin(); } });
}

async function boot(force) {
  applyLang();
  let hasHint = false;
  try { hasHint = !!localStorage.getItem(HINT); } catch (e) { /* ignore */ }
  if (!hasHint && !force) return showLogin();
  app.innerHTML = spinner();
  try {
    me = await get("/me");
  } catch (e) {
    if (e.status === 401) return showLogin();
    app.innerHTML = errorBlock(e);
    return;
  }
  if (!location.hash || location.hash === "#") location.hash = home();
  hint(true);
  drawShell();
  route();
}

function drawShell() {
  applyLang();
  const tabs = TABS.filter((x) => SCREENS[x.id].roles.includes(me.role));
  app.innerHTML = `
    <header class="top"><div class="top-in">
      <h1 id="screenTitle"></h1>
      <button class="icon-btn lang" id="langBtn" aria-label="${esc(t("language"))}">${getLang() === "ar" ? "FR" : "عربي"}</button>
      <button class="icon-btn" id="logoutBtn" aria-label="${esc(t("logout"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg></button>
    </div></header>
    <main id="view" class="view" tabindex="-1"></main>
    <nav class="tabs" aria-label="${esc(t("menu"))}">${tabs.map((x) => `<a href="#/${x.id}" data-tab="${x.id}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${x.icon}"/></svg><span>${esc(t("tab_" + x.id))}</span></a>`).join("")}</nav>`;
  $("#langBtn").onclick = () => { setLang(getLang() === "ar" ? "fr" : "ar"); drawShell(); route(); };
  $("#logoutBtn").onclick = async () => { try { await post("/logout"); } catch (e) { /* session may already be gone */ } location.hash = ""; showLogin(); };
}

async function route() {
  if (!me) return;
  const seq = ++renderSeq;
  const { name, params } = parseHash();
  const screen = SCREENS[name];
  const view = $("#view");
  if (cleanup) { cleanup(); cleanup = null; }
  if (!screen || !screen.roles.includes(me.role)) { location.replace(home()); return; }
  $$tabs(screen.tab);
  // Each render gets its own container; a superseded screen keeps writing into a detached node, never into the current one.
  const box = document.createElement("div");
  box.className = "screen";
  box.innerHTML = spinner();
  view.replaceChildren(box);
  window.scrollTo(0, 0);
  try {
    const mod = await screen.load();
    if (seq !== renderSeq) return;
    $("#screenTitle").textContent = t("tab_" + (["import", "users", "stores"].includes(name) ? name : screen.tab));
    const c = (await mod.render(box, params, me)) || null;
    if (seq === renderSeq) cleanup = c; else if (c) c();
  } catch (e) {
    if (seq === renderSeq) box.innerHTML = errorBlock(e);
  }
}
function $$tabs(active) {
  document.querySelectorAll(".tabs a").forEach((a) => { if (a.dataset.tab === active) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
}

window.addEventListener("hashchange", route);
authEvents.addEventListener("expired", () => { if (me) showLogin(t("sessionExpired")); });
boot(false);
