// Stores (owner): every store, its details (names, address, map pin, phones, Instagram / Facebook, opening hours, kind,
// online selling, on/off) and a small form to add one. Stores are never deleted: switching one off is enough.
import { get, post, patch } from "./api.js";
import { t, getLang } from "./i18n.js";
import { esc, $, toast, toastError, busy, empty, resetStores, storeName } from "./ui.js";

const BRANDS = ["abdellis", "mamlakat-asaka"];
const brandLabel = (b) => (b === "abdellis" ? "Abdelli’s" : b === "mamlakat-asaka" ? "Mamlakat Asaka" : b);
const wilayaLabel = (w) => (w ? `${w.code} · ${getLang() === "ar" ? w.nameAr : w.nameFr}` : "");
const opts = (list, cur, label) => list.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(label(v))}</option>`).join("");
const wilayaOpts = (wilayas, cur) => wilayas.map((w) => `<option value="${w.code}"${w.code === cur ? " selected" : ""}>${esc(wilayaLabel(w))}</option>`).join("");
const kindOpts = (cur) => opts(["retail", "wholesale"], cur, (k) => t("kind_" + k));
const field = (name, label, val, extra = "") => `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(val ?? "")}" ${extra}></label>`;
const area = (name, label, val, extra = "") => `<label class="field"><span>${esc(label)}</span><textarea name="${name}" rows="2" ${extra}>${esc(val ?? "")}</textarea></label>`;
const sw = (name, label, on) => `<label class="switch"><input type="checkbox" name="${name}" ${on ? "checked" : ""}><span class="knob" aria-hidden="true"></span><span>${esc(label)}</span></label>`;
const badges = (s) => `<span class="badge ${s.active ? "st-confirmed" : "st-cancelled"}">${esc(t(s.active ? "active" : "inactive"))}</span>
  <span class="badge kd-${esc(s.kind)}">${esc(t("kind_" + s.kind))}</span>${s.sellsOnline ? `<span class="badge st-shipped">${esc(t("sellsOnlineShort"))}</span>` : ""}`;

/** +213772997527 -> 0772 99 75 27; +21321234567 -> 021 23 45 67 */
function fmtPhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  const n = d.startsWith("213") ? "0" + d.slice(3) : d;
  if (n.length === 10) return `${n.slice(0, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)} ${n.slice(8)}`;
  if (n.length === 9) return `${n.slice(0, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7)}`;
  return String(p || "");
}
const slugify = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const missing = (s) => [!(s.addressAr || s.addressFr) && "address", !s.phones.length && "phones", s.lat === null && "map"].filter(Boolean);

/** The two numbers of a pasted Google Maps position: "36.66955, 3.09508", a maps URL with @lat,lng or !3dlat!4dlng. */
function pastedPosition(text) {
  const s = String(text || "");
  const m = /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s) || /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) || /(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/.exec(s);
  return m ? [m[1], m[2]] : null;
}
const coord = (v) => { const x = String(v).trim().replace(",", "."); return x === "" ? null : Number(x); };

// Server field errors ({ error: "invalid", fields }) mapped to a precise message.
const FIELD_ERR = { id: "err_storeId", nameAr: "err_storeName", nameFr: "err_storeName", phones: "err_storePhones", instagram: "err_instagram", facebook: "err_facebook", lat: "err_latlng", lng: "err_latlng" };
function showError(ex, form) {
  const f = ex.code === "invalid" && Array.isArray(ex.data?.fields) ? ex.data.fields.find((x) => FIELD_ERR[x]) : null;
  if (!f) return toastError(ex);
  toast(t(FIELD_ERR[f]), "err");
  form.elements[f]?.focus();
}

export async function render(el, params) {
  if (params[0]) return editor(el, decodeURIComponent(params[0]));
  return list(el);
}

async function list(el) {
  const [{ stores }, { wilayas }] = await Promise.all([get("/stores/full"), get("/wilayas")]);
  const wil = new Map(wilayas.map((w) => [w.code, w]));
  el.innerHTML = `
    <a class="back" href="#/settings">${esc(t("back"))}</a>
    ${stores.length ? stores.map((s) => {
      const addr = getLang() === "ar" ? s.addressAr || s.addressFr : s.addressFr || s.addressAr;
      const miss = s.active ? missing(s) : [];
      return `
      <a class="card row-card" href="#/stores/${encodeURIComponent(s.id)}">
        <strong>${esc(storeName(s))}</strong>
        <div class="badges">${badges(s)}</div>
        <div class="muted small">${esc(wilayaLabel(wil.get(s.wilaya)))}${addr ? " · " + esc(addr) : ""}</div>
        ${miss.length ? `<div class="small warn-text">${esc(t("toComplete", { list: miss.map((k) => t("missing_" + k)).join(", ") }))}</div>` : ""}
      </a>`;
    }).join("") : empty(t("noStores"))}
    <section class="card"><h3>${esc(t("addStore"))}</h3>
      <form id="sNew" novalidate>
        ${field("nameFr", t("nameFr"), "", 'dir="ltr" lang="fr" maxlength="100"')}
        ${field("nameAr", t("nameAr"), "", 'dir="rtl" lang="ar" maxlength="100"')}
        <label class="field"><span>${esc(t("storeId"))}</span><input name="id" dir="ltr" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="40" placeholder="oran-centre"><small>${esc(t("storeIdHelp"))}</small></label>
        <div class="row2">
          <label class="field"><span>${esc(t("wilaya"))}</span><select name="wilaya">${wilayaOpts(wilayas, 16)}</select></label>
          <label class="field"><span>${esc(t("kind"))}</span><select name="kind">${kindOpts("retail")}</select></label>
        </div>
        <button class="btn btn-red btn-block" type="submit">${esc(t("create"))}</button>
      </form></section>`;

  const form = $("#sNew", el), f = form.elements;
  let idTouched = false;
  f.id.addEventListener("input", () => { idTouched = f.id.value.trim() !== ""; });
  f.nameFr.addEventListener("input", () => { if (!idTouched) f.id.value = slugify(f.nameFr.value); });
  form.onsubmit = (e) => {
    e.preventDefault();
    let nameAr = f.nameAr.value.trim(), nameFr = f.nameFr.value.trim();
    if (!nameAr && !nameFr) { toast(t("err_storeName"), "err"); f.nameFr.focus(); return; }
    nameAr = nameAr || nameFr; nameFr = nameFr || nameAr;
    const id = f.id.value.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(id) || id === "full") { toast(t("err_storeId"), "err"); f.id.focus(); return; }
    // Created switched off: it goes live once its details are filled in and "active" is turned on.
    const body = { id, nameAr, nameFr, wilaya: Number(f.wilaya.value), kind: f.kind.value, active: false, sellsOnline: false };
    busy(form.querySelector("button[type=submit]"), async () => {
      try {
        const s = await post("/stores", body);
        resetStores();
        toast(t("storeCreated"));
        location.hash = "#/stores/" + encodeURIComponent(s.id);
      } catch (ex) { showError(ex, form); }
    });
  };
}

async function editor(el, id) {
  const [s, { wilayas }] = await Promise.all([get("/stores/" + encodeURIComponent(id)), get("/wilayas")]);
  const brands = s.brand && !BRANDS.includes(s.brand) ? [...BRANDS, s.brand] : BRANDS;
  const mapUrl = (lat, lng) => `https://www.google.com/maps?q=${lat},${lng}`;
  el.innerHTML = `
    <a class="back" href="#/stores">${esc(t("back"))}</a>
    <h2>${esc(storeName(s))}</h2>
    <div class="badges">${badges(s)}</div>
    <form id="sForm" novalidate>
      <section class="card"><h3>${esc(t("storeNames"))}</h3>
        ${field("nameAr", t("nameAr"), s.nameAr, 'dir="rtl" lang="ar" maxlength="100"')}
        ${field("nameFr", t("nameFr"), s.nameFr, 'dir="ltr" lang="fr" maxlength="100"')}
        ${field("nameEn", t("nameEn"), s.nameEn, 'dir="ltr" lang="en" maxlength="100"')}
      </section>
      <section class="card"><h3>${esc(t("storeLocation"))}</h3>
        <label class="field"><span>${esc(t("wilaya"))}</span><select name="wilaya">${wilayaOpts(wilayas, s.wilaya)}</select></label>
        ${area("addressAr", t("addressAr"), s.addressAr, 'dir="rtl" lang="ar" maxlength="300"')}
        ${area("addressFr", t("addressFr"), s.addressFr, 'dir="ltr" lang="fr" maxlength="300"')}
        <div class="row2">
          ${field("lat", t("lat"), s.lat ?? "", 'inputmode="decimal" dir="ltr" autocomplete="off" placeholder="36.66955"')}
          ${field("lng", t("lng"), s.lng ?? "", 'inputmode="decimal" dir="ltr" autocomplete="off" placeholder="3.09508"')}
        </div>
        <p class="muted small">${esc(t("mapHint"))}</p>
        <a id="mapLink" class="small" target="_blank" rel="noopener noreferrer" href="${s.lat === null ? "#" : esc(mapUrl(s.lat, s.lng))}"${s.lat === null ? " hidden" : ""}>${esc(t("openMap"))}</a>
      </section>
      <section class="card"><h3>${esc(t("storeContact"))}</h3>
        <label class="field"><span>${esc(t("storePhones"))}</span><textarea name="phones" rows="3" dir="ltr" inputmode="tel" placeholder="0772 99 75 27">${esc(s.phones.map(fmtPhone).join("\n"))}</textarea></label>
        ${field("instagram", "Instagram", s.instagram, 'dir="ltr" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="300" placeholder="https://www.instagram.com/…"')}
        ${field("facebook", "Facebook", s.facebook, 'dir="ltr" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" maxlength="300" placeholder="https://www.facebook.com/…"')}
        <p class="muted small">${esc(t("socialHint"))}</p>
      </section>
      <section class="card"><h3>${esc(t("hoursTitle"))}</h3>
        ${field("hoursFr", t("hoursFr"), s.hoursFr, 'dir="ltr" lang="fr" maxlength="200" placeholder="Sam–Jeu 10h–20h"')}
        ${field("hoursAr", t("hoursAr"), s.hoursAr, 'dir="rtl" lang="ar" maxlength="200" placeholder="السبت–الخميس 10:00–20:00"')}
        <p class="muted small">${esc(t("hoursHint"))}</p>
      </section>
      <section class="card"><h3>${esc(t("storeSettings"))}</h3>
        <div class="row2">
          <label class="field"><span>${esc(t("kind"))}</span><select name="kind">${kindOpts(s.kind)}</select></label>
          <label class="field"><span>${esc(t("brand"))}</span><select name="brand"><option value="">${esc(t("noBrand"))}</option>${opts(brands, s.brand, brandLabel)}</select></label>
        </div>
        ${sw("sellsOnline", t("sellsOnline"), s.sellsOnline)}
        <p class="muted small" id="wsNote">${esc(t("wholesaleNoOnline"))}</p>
        ${sw("active", t("storeActive"), s.active)}
        <p class="muted small">${esc(t("activeHint"))}</p>
      </section>
      <button class="btn btn-red btn-block" type="submit">${esc(t("save"))}</button>
    </form>`;

  const form = $("#sForm", el), f = form.elements;
  const syncKind = () => {
    const ws = f.kind.value === "wholesale";
    if (ws) f.sellsOnline.checked = false;
    f.sellsOnline.disabled = ws;
    f.sellsOnline.closest(".switch").classList.toggle("off", ws);
    $("#wsNote", el).hidden = !ws;
  };
  f.kind.addEventListener("change", syncKind);
  syncKind();

  const syncMap = () => {
    const lat = coord(f.lat.value), lng = coord(f.lng.value), link = $("#mapLink", el);
    const ok = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    link.hidden = !ok;
    if (ok) link.href = mapUrl(lat, lng);
  };
  // Pasting "36.66955, 3.09508" (or a Google Maps link) into either box fills both.
  const splitPosition = () => {
    for (const input of [f.lat, f.lng]) {
      const pos = pastedPosition(input.value);
      if (pos) { [f.lat.value, f.lng.value] = pos; break; }
    }
    syncMap();
  };
  for (const input of [f.lat, f.lng]) {
    input.addEventListener("paste", () => setTimeout(splitPosition, 0));
    input.addEventListener("change", splitPosition);
  }

  form.onsubmit = (e) => {
    e.preventDefault();
    splitPosition();
    let nameAr = f.nameAr.value.trim(), nameFr = f.nameFr.value.trim();
    if (!nameAr && !nameFr) { toast(t("err_storeName"), "err"); f.nameAr.focus(); return; }
    nameAr = nameAr || nameFr; nameFr = nameFr || nameAr;
    const lat = coord(f.lat.value), lng = coord(f.lng.value);
    if ((lat === null) !== (lng === null) || (lat !== null && !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180))) { toast(t("err_latlng"), "err"); f.lat.focus(); return; }
    const phones = f.phones.value.split("\n").map((x) => x.trim()).filter(Boolean);
    if (phones.length > 4) { toast(t("err_storePhones"), "err"); f.phones.focus(); return; }
    const kind = f.kind.value;
    const body = {
      nameAr, nameFr, nameEn: f.nameEn.value.trim(), wilaya: Number(f.wilaya.value),
      addressAr: f.addressAr.value.trim(), addressFr: f.addressFr.value.trim(), lat, lng, phones,
      instagram: f.instagram.value.trim(), facebook: f.facebook.value.trim(), hoursFr: f.hoursFr.value.trim(), hoursAr: f.hoursAr.value.trim(),
      kind, brand: f.brand.value || null, sellsOnline: kind !== "wholesale" && f.sellsOnline.checked, active: f.active.checked,
    };
    busy(form.querySelector("button[type=submit]"), async () => {
      try {
        await patch("/stores/" + encodeURIComponent(s.id), body);
        resetStores(); // store pickers (stock, import, team) reload with the new names / status
        toast(t("saved"));
        await editor(el, s.id); // shows the stored, normalised values (phones, links)
      } catch (ex) { showError(ex, form); }
    });
  };
}
