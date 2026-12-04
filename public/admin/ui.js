// Shared UI helpers: escaping, toasts, confirm/prompt dialogs, formatting. Every dynamic string goes through esc().
import { t, getLang, errorText } from "./i18n.js";

const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ENT[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function money(n) {
  const lang = getLang();
  return new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US").format(n) + " " + (lang === "ar" ? "د.ج" : "DA");
}
export function fmtDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString(getLang() === "ar" ? "ar-DZ-u-nu-latn" : "fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
/** +213772997527 -> 0772 99 75 27 */
export function localPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  const n = d.startsWith("213") ? "0" + d.slice(3) : d;
  return n.length === 10 ? `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8)}` : String(p || "");
}

let toastTimer;
export function toast(msg, kind = "ok") {
  let el = $("#toast");
  if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite"); document.body.append(el); }
  el.textContent = msg; el.className = "toast " + kind; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, kind === "err" ? 6000 : 2800);
}
export const toastError = (e) => toast(errorText(e), "err");

function dialog(innerHtml, onMount) {
  return new Promise((resolve) => {
    const wrap = document.createElement("div");
    wrap.className = "modal";
    wrap.innerHTML = `<div class="modal-box" role="dialog" aria-modal="true">${innerHtml}</div>`;
    document.body.append(wrap);
    const done = (v) => { wrap.remove(); resolve(v); };
    wrap.addEventListener("click", (e) => { if (e.target === wrap) done(null); });
    onMount(wrap, done);
  });
}
export const confirmBox = (message, okLabel) =>
  dialog(
    `<p class="modal-msg">${esc(message)}</p><div class="row2"><button class="btn btn-ghost" data-x="no">${esc(t("cancelDialog"))}</button><button class="btn btn-danger" data-x="yes">${esc(okLabel || t("yes"))}</button></div>`,
    (w, done) => { w.querySelector("[data-x=no]").onclick = () => done(false); w.querySelector("[data-x=yes]").onclick = () => done(true); w.querySelector("[data-x=no]").focus(); },
  ).then((v) => v === true);
export const promptBox = (message, type = "text") =>
  dialog(
    `<label class="field"><span>${esc(message)}</span><input type="${type}" autocomplete="new-password"></label><div class="row2"><button class="btn btn-ghost" data-x="no">${esc(t("cancelDialog"))}</button><button class="btn btn-red" data-x="ok">${esc(t("ok"))}</button></div>`,
    (w, done) => { const i = w.querySelector("input"); i.focus(); w.querySelector("[data-x=no]").onclick = () => done(null); w.querySelector("[data-x=ok]").onclick = () => done(i.value); },
  );

/** Disables the button while fn runs so a double tap cannot send twice. */
export async function busy(btn, fn) {
  if (btn.disabled) return;
  btn.disabled = true; btn.classList.add("loading");
  try { return await fn(); } finally { btn.disabled = false; btn.classList.remove("loading"); }
}

export const spinner = () => `<div class="center muted" role="status">${esc(t("loading"))}</div>`;
export const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;
export const errorBlock = (e) => `<div class="empty err">${esc(errorText(e))}</div>`;

/** Localised store name from an /admin/api/stores entry. */
export const storeName = (s) => (getLang() === "ar" ? s.nameAr || s.nameFr : s.nameFr || s.nameAr);
export const productName = (names) => (getLang() === "ar" ? names.ar || names.fr : names.fr || names.ar);

export function storeOptions(stores, selected, withAll) {
  return (withAll ? `<option value="">${esc(withAll)}</option>` : "") +
    stores.map((s) => `<option value="${esc(s.id)}"${s.id === selected ? " selected" : ""}>${esc(storeName(s))}</option>`).join("");
}

let storesCache = null;
export async function loadStores() {
  if (!storesCache) {
    const { get } = await import("./api.js");
    storesCache = (await get("/stores")).stores;
  }
  return storesCache;
}
export const resetStores = () => { storesCache = null; };
