// Orders: list (status chips, search, paging) and detail (customer, items, receipt, WhatsApp/call, status buttons).
import { get, post } from "./api.js";
import { t, tl, getLang } from "./i18n.js";
import { esc, $, $$, money, fmtDate, localPhone, toast, toastError, confirmBox, busy, spinner, empty, errorBlock, loadStores, storeOptions } from "./ui.js";

const STATUSES = ["new", "awaiting_payment", "confirmed", "shipped", "delivered", "cancelled", "returned"];
// Mirrors TRANSITIONS in src/routes/admin/orders.ts. awaiting_payment -> confirmed only through "payment received".
const NEXT = {
  new: ["confirmed", "cancelled"],
  awaiting_payment: ["cancelled"],
  confirmed: ["shipped", "cancelled"],
  shipped: ["delivered", "returned", "cancelled"],
  delivered: ["returned"],
};
const colorLabel = (c) => (t("c_" + c) === "c_" + c ? c : t("c_" + c));
const CONFIRM = new Set(["cancelled", "returned"]);
const badge = (s) => `<span class="badge st-${esc(s)}">${esc(t("st_" + s))}</span>`;

export async function render(el, params, me) {
  return params[0] ? detail(el, decodeURIComponent(params[0]), me) : list(el, me);
}

async function list(el, me) {
  const state = { status: "", q: "", store: "", cursor: null };
  const stores = me.role === "owner" ? await loadStores().catch(() => []) : [];
  el.innerHTML = `
    <div class="filters">
      <input id="q" type="search" inputmode="search" placeholder="${esc(t("searchOrders"))}" aria-label="${esc(t("searchOrders"))}">
      ${stores.length > 1 ? `<select id="storeSel" aria-label="${esc(t("store"))}">${storeOptions(stores.filter((s) => s.sellsOnline), "", t("allStores"))}</select>` : ""}
    </div>
    <div class="chips" id="chips">${["", ...STATUSES].map((s) => `<button class="chip" data-s="${s}" aria-pressed="${s === ""}">${esc(s ? t("st_" + s) : t("all"))}</button>`).join("")}</div>
    <div id="rows"></div><div id="more"></div>`;
  const rows = $("#rows", el), more = $("#more", el);

  async function load(reset) {
    if (reset) { state.cursor = null; rows.innerHTML = spinner(); }
    const qs = new URLSearchParams();
    if (state.status) qs.set("status", state.status);
    if (state.q) qs.set("q", state.q);
    if (state.store) qs.set("store", state.store);
    if (state.cursor) qs.set("cursor", state.cursor);
    more.innerHTML = "";
    try {
      const r = await get("/orders?" + qs);
      if (reset) rows.innerHTML = "";
      if (reset && !r.orders.length) rows.innerHTML = empty(t("noOrders"));
      rows.insertAdjacentHTML("beforeend", r.orders.map((o) => `
        <a class="card row-card" href="#/orders/${encodeURIComponent(o.number)}">
          <div class="rc-top"><strong>${esc(o.number)}</strong>${badge(o.status)}</div>
          <div class="rc-mid">${esc(o.name)} · <bdi dir="ltr">${esc(localPhone(o.phone))}</bdi></div>
          <div class="rc-bot"><span>${esc(t("items", { n: o.itemCount }))} · ${esc(t("pay_" + o.payment))}</span><strong>${esc(money(o.total))}</strong></div>
          <div class="muted small">${esc(fmtDate(o.createdAt))}</div>
        </a>`).join(""));
      state.cursor = r.nextCursor;
      if (r.nextCursor) { more.innerHTML = `<button class="btn btn-ghost btn-block" id="moreBtn">${esc(t("loadMore"))}</button>`; $("#moreBtn", el).onclick = (e) => busy(e.currentTarget, () => load(false)); }
    } catch (e) {
      if (reset) rows.innerHTML = errorBlock(e); else toastError(e);
    }
  }
  $("#chips", el).onclick = (e) => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    state.status = b.dataset.s;
    $$("#chips .chip", el).forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
    load(true);
  };
  let timer;
  $("#q", el).oninput = (e) => { clearTimeout(timer); timer = setTimeout(() => { state.q = e.target.value.trim(); load(true); }, 350); };
  const sel = $("#storeSel", el);
  if (sel) sel.onchange = () => { state.store = sel.value; load(true); };
  await load(true);
}

function recap(o, lang) {
  const lines = o.items.map((i) => `- ${i.name} (${tl(lang, "c_" + i.color) === "c_" + i.color ? i.color : tl(lang, "c_" + i.color)} ${i.size}) x${i.qty} = ${money2(i.unitPrice * i.qty, lang)}`);
  const place = (lang === "ar" ? o.wilayaName.ar : o.wilayaName.fr) || o.wilaya;
  return [
    tl(lang, "wa_hello", { name: o.name }),
    tl(lang, "wa_order", { n: o.number }),
    ...lines,
    `${tl(lang, "delivery")}: ${tl(lang, "dl_" + o.delivery)} - ${place}`,
    `${tl(lang, "total")}: ${money2(o.total, lang)}`,
    tl(lang, "wa_thanks"),
  ].join("\n");
}
const money2 = (n, lang) => new Intl.NumberFormat(lang === "fr" ? "fr-FR" : "en-US").format(n) + " " + (lang === "ar" ? "د.ج" : "DA");

async function detail(el, number, me) {
  const o = await get("/orders/" + encodeURIComponent(number));
  const stores = me.role === "owner" ? await loadStores().catch(() => []) : [];
  const place = (getLang() === "ar" ? o.wilayaName.ar : o.wilayaName.fr) || String(o.wilaya);
  const digits = String(o.phone).replace(/\D/g, "");
  const wa = `https://wa.me/${digits}?text=${encodeURIComponent(recap(o, ["ar", "fr", "en"].includes(o.lang) ? o.lang : "fr"))}`;
  const next = NEXT[o.status] || [];
  const canReassign = me.role === "owner" && ["new", "awaiting_payment", "confirmed"].includes(o.status) && stores.filter((s) => s.sellsOnline).length > 1;
  el.innerHTML = `
    <a class="back" href="#/orders">${esc(t("back"))}</a>
    <section class="card">
      <div class="rc-top"><h2>${esc(o.number)}</h2>${badge(o.status)}</div>
      <p class="muted small">${esc(fmtDate(o.createdAt))} · ${esc(t("src_" + o.source))}</p>
      <dl class="kv">
        <dt>${esc(t("customer"))}</dt><dd>${esc(o.name)}</dd>
        <dt>${esc(t("phone"))}</dt><dd dir="ltr" class="ltr">${esc(localPhone(o.phone))}</dd>
        <dt>${esc(t("wilaya"))}</dt><dd>${esc(place)}${o.commune ? " - " + esc(o.commune) : ""}</dd>
        ${o.address ? `<dt>${esc(t("address"))}</dt><dd>${esc(o.address)}</dd>` : ""}
        <dt>${esc(t("delivery"))}</dt><dd>${esc(t("dl_" + o.delivery))}${o.pickupStore ? " - " + esc(o.pickupStore) : ""}</dd>
        <dt>${esc(t("payment"))}</dt><dd>${esc(t("pay_" + o.payment))}${o.paid ? " ✓ " + esc(t("paid")) : ""}</dd>
        ${o.note ? `<dt>${esc(t("note"))}</dt><dd>${esc(o.note)}</dd>` : ""}
      </dl>
      <div class="row2">
        <a class="btn btn-ghost" href="tel:${esc(o.phone)}">${esc(t("call"))}</a>
        <a class="btn btn-wa" href="${esc(wa)}" target="_blank" rel="noopener">${esc(t("whatsapp"))}</a>
      </div>
    </section>
    <section class="card">
      <h3>${esc(t("itemsTitle"))}</h3>
      ${o.items.map((i) => `<div class="line"><span>${esc(i.name)} <span class="muted">(${esc(colorLabel(i.color))} · ${esc(i.size)})</span> × ${esc(i.qty)}</span><strong>${esc(money(i.unitPrice * i.qty))}</strong></div>`).join("")}
      <div class="line"><span>${esc(t("subtotal"))}</span><span>${esc(money(o.subtotal))}</span></div>
      <div class="line"><span>${esc(t("fee"))}</span><span>${esc(money(o.fee))}</span></div>
      <div class="line total"><span>${esc(t("total"))}</span><strong>${esc(money(o.total))}</strong></div>
    </section>
    ${o.receiptUrl ? `<section class="card"><h3>${esc(t("receipt"))}</h3><a href="${esc(o.receiptUrl)}" target="_blank" rel="noopener"><img class="receipt" src="${esc(o.receiptUrl)}" alt="${esc(t("receipt"))}"></a></section>` : ""}
    <section class="card" id="actions">
      ${o.status === "awaiting_payment" ? `<button class="btn btn-red btn-block" data-paid>${esc(t("paymentReceived"))}</button>` : ""}
      ${next.map((s) => `<button class="btn ${CONFIRM.has(s) ? "btn-danger" : "btn-red"} btn-block" data-to="${s}">${esc(t("do_" + s))}</button>`).join("")}
      ${!next.length && o.status !== "awaiting_payment" ? `<p class="muted center">${esc(t("noActions"))}</p>` : ""}
      ${canReassign ? `<label class="field"><span>${esc(t("moveStore"))}</span><select id="mvStore">${storeOptions(stores.filter((s) => s.sellsOnline && s.id !== o.storeId), "", t("choose"))}</select></label><button class="btn btn-ghost btn-block" id="mvBtn">${esc(t("moveStoreBtn"))}</button>` : ""}
    </section>
    <section class="card"><h3>${esc(t("history"))}</h3>
      ${o.events.map((e) => `<div class="ev"><span class="muted small">${esc(fmtDate(e.at))}</span> ${e.from ? badge(e.from) + " → " : ""}${badge(e.to)} ${e.userName ? `<span class="muted small">${esc(e.userName)}</span>` : ""}${e.note ? `<div class="small">${esc(e.note)}</div>` : ""}</div>`).join("") || `<p class="muted">-</p>`}
    </section>`;
  const reload = () => detail(el, number, me);
  const run = (btn, fn) => busy(btn, async () => { try { await fn(); toast(t("saved")); await reload(); } catch (e) { toastError(e); await reload().catch(() => {}); } });
  $("[data-paid]", el)?.addEventListener("click", (e) => run(e.currentTarget, () => post(`/orders/${encodeURIComponent(number)}/paid`)));
  $$("[data-to]", el).forEach((b) => b.addEventListener("click", async () => {
    const to = b.dataset.to;
    if (CONFIRM.has(to) && !(await confirmBox(t("confirm_" + to, { n: number }), t("do_" + to)))) return;
    run(b, () => post(`/orders/${encodeURIComponent(number)}/status`, { to }));
  }));
  $("#mvBtn", el)?.addEventListener("click", (e) => {
    const v = $("#mvStore", el).value; if (!v) return;
    run(e.currentTarget, () => post(`/orders/${encodeURIComponent(number)}/store`, { storeId: v }));
  });
}
