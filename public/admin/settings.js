// Settings (owner): delivery, payments, WhatsApp, phones, Telegram, per-wilaya fees. Each card saves on its own.
import { get, put } from "./api.js";
import { t, getLang } from "./i18n.js";
import { esc, $, $$, toast, toastError, busy } from "./ui.js";

const sw = (name, label, on) => `<label class="switch"><input type="checkbox" name="${name}" ${on ? "checked" : ""}><span class="knob" aria-hidden="true"></span><span>${esc(label)}</span></label>`;
const inp = (name, label, val, extra = "") => `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(val ?? "")}" ${extra}></label>`;
const numAttr = 'type="number" inputmode="numeric" min="0" step="1"';
const digitsOnly = (s) => String(s || "").replace(/\D/g, "");

function card(id, title, body) {
  return `<section class="card"><h3>${esc(title)}</h3><form id="${id}" novalidate>${body}<button class="btn btn-red btn-block" type="submit">${esc(t("save"))}</button></form></section>`;
}
/** Wires a card form: collect() returns a value or throws a translation key; PUT to path. */
function wire(el, id, path, collect) {
  const form = $("#" + id, el);
  form.onsubmit = (e) => {
    e.preventDefault();
    busy(form.querySelector("button[type=submit]"), async () => {
      let v;
      try { v = collect(form.elements); } catch (k) { toast(t(String(k)), "err"); return; }
      try { await put(path, v); toast(t("saved")); } catch (ex) { toastError(ex); }
    });
  };
}

export async function render(el) {
  const [delivery, ccp, bm, wa, phones, tg, wil] = await Promise.all([
    get("/settings/delivery"), get("/settings/ccp"), get("/settings/baridimob"), get("/settings/whatsapp"),
    get("/settings/phones"), get("/settings/telegram"), get("/wilayas"),
  ]);
  const ar = getLang() === "ar";
  el.innerHTML = `
    <div class="row2"><a class="btn btn-ghost" href="#/users">${esc(t("tab_users"))}</a><a class="btn btn-ghost" href="#/stores">${esc(t("tab_stores"))}</a></div>
    ${card("fDelivery", t("deliveryTitle"), inp("freeFrom", t("freeFrom"), delivery.freeFrom, numAttr) + inp("exchangeDays", t("exchangeDays"), delivery.exchangeDays, numAttr))}
    ${card("fCcp", "CCP", sw("enabled", t("enabled"), ccp.enabled) + inp("holder", t("holder"), ccp.holder) + inp("account", t("ccpAccount"), ccp.account, 'inputmode="numeric" dir="ltr"') + inp("key", t("ccpKey"), ccp.key, 'inputmode="numeric" dir="ltr" maxlength="2"') + inp("rip", "RIP (20)", ccp.rip, 'inputmode="numeric" dir="ltr" maxlength="20"'))}
    ${card("fBm", "BaridiMob", sw("enabled", t("enabled"), bm.enabled) + inp("rip", "RIP (20)", bm.rip, 'inputmode="numeric" dir="ltr" maxlength="20"'))}
    ${card("fWa", "WhatsApp", inp("wa", t("whatsappNumber"), wa, 'inputmode="tel" dir="ltr" placeholder="0772 99 75 27"'))}
    ${card("fPh", t("phonesTitle"), `<label class="field"><span>${esc(t("phonesHelp"))}</span><textarea name="phones" rows="3" dir="ltr">${esc((phones || []).join("\n"))}</textarea></label>`)}
    ${card("fTg", "Telegram", inp("chatId", t("telegramChat"), tg.chatId, 'dir="ltr"'))}
    <section class="card"><h3>${esc(t("feesTitle"))}</h3>
      <form id="fWil" novalidate>
        <div class="wil head"><span></span><span>${esc(t("feeHome"))}</span><span>${esc(t("feeDesk"))}</span></div>
        ${wil.wilayas.map((w) => `<div class="wil" data-code="${w.code}"><span class="wn">${w.code} · ${esc(ar ? w.nameAr : w.nameFr)}</span><input ${numAttr} value="${esc(w.feeHome)}" data-k="home" aria-label="${esc(t("feeHome"))} ${w.code}"><input ${numAttr} value="${esc(w.feeDesk)}" data-k="desk" aria-label="${esc(t("feeDesk"))} ${w.code}"></div>`).join("")}
        <button class="btn btn-red btn-block" type="submit">${esc(t("save"))}</button>
      </form></section>`;

  const int = (v, max) => { const n = Number(String(v).trim()); if (String(v).trim() === "" || !Number.isInteger(n) || n < 0 || n > max) throw "err_invalid"; return n; };
  wire(el, "fDelivery", "/settings/delivery", (f) => ({ freeFrom: int(f.freeFrom.value, 10000000), exchangeDays: int(f.exchangeDays.value, 60) }));
  wire(el, "fCcp", "/settings/ccp", (f) => {
    const v = { enabled: f.enabled.checked, holder: f.holder.value.trim(), account: digitsOnly(f.account.value), key: digitsOnly(f.key.value), rip: digitsOnly(f.rip.value) };
    if (v.enabled && !(v.holder && v.account && v.key && v.rip)) throw "err_paymentIncomplete";
    return v;
  });
  wire(el, "fBm", "/settings/baridimob", (f) => {
    const v = { enabled: f.enabled.checked, rip: digitsOnly(f.rip.value) };
    if (v.enabled && !v.rip) throw "err_paymentIncomplete";
    return v;
  });
  wire(el, "fWa", "/settings/whatsapp", (f) => {
    let d = digitsOnly(f.wa.value);
    if (d.startsWith("0")) d = "213" + d.slice(1);
    if (!/^213\d{9}$/.test(d)) throw "err_whatsappInvalid";
    return d;
  });
  wire(el, "fPh", "/settings/phones", (f) => {
    const list = f.phones.value.split("\n").map((s) => s.trim()).filter(Boolean);
    if (!list.length || list.length > 4) throw "err_phonesInvalid";
    return list;
  });
  wire(el, "fTg", "/settings/telegram", (f) => { if (!f.chatId.value.trim()) throw "err_invalid"; return { chatId: f.chatId.value.trim() }; });
  wire(el, "fWil", "/wilayas", () => $$(".wil[data-code]", el).map((r) => ({
    code: Number(r.dataset.code), feeHome: int($("[data-k=home]", r).value, 20000), feeDesk: int($("[data-k=desk]", r).value, 20000),
  })));
}
