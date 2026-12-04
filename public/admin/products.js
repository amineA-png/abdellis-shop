// Products: list (photo, status, total stock) and editor (photos, names, price, colours, sizes, descriptions, stock grid).
import { get, post, patch } from "./api.js";
import { t } from "./i18n.js";
import { esc, $, $$, money, toast, toastError, busy, spinner, empty, errorBlock, loadStores, productName } from "./ui.js";
import { mountPhotos } from "./photos.js";
import { mountStockGrid } from "./stock.js";

const PRESET_COLORS = ["black", "white", "brown", "tan", "red", "navy", "grey", "green"];
const CATS = ["men", "women", "kids"];
const TYPES = ["sneaker", "boot", "loafer", "sandal", "clog"];
const ORIGINS = ["local", "import"];
const BRANDS = ["abdellis", "mamlakat-asaka"];
const TAGS = ["", "new", "best"];
const colorLabel = (c) => (t("c_" + c) === "c_" + c ? c : t("c_" + c));
const statusBadge = (s) => `<span class="badge ps-${esc(s)}">${esc(t("ps_" + s))}</span>`;

export async function render(el, params, me) {
  if (params[0] === "new") return editor(el, null, me);
  if (params[0]) return editor(el, Number(params[0]), me);
  return list(el, me);
}

async function list(el, me) {
  let status = "";
  el.innerHTML = `
    <a class="btn btn-red btn-block" href="#/products/new">+ ${esc(t("newProduct"))}</a>
    <div class="chips" id="pchips">${["", "draft", "published", "archived"].map((s) => `<button class="chip" data-s="${s}" aria-pressed="${s === ""}">${esc(s ? t("ps_" + s) : t("all"))}</button>`).join("")}</div>
    <div id="plist"></div>`;
  const box = $("#plist", el);
  let totals = null;
  async function stockTotals() {
    const sums = {};
    for (const s of await loadStores()) {
      try { for (const r of (await get("/stock?store=" + encodeURIComponent(s.id))).rows) sums[r.productId] = (sums[r.productId] || 0) + r.qty; } catch (e) { /* hidden for this role */ }
    }
    return sums;
  }
  const fill = () => $$("[data-stock]", box).forEach((n) => { n.textContent = t("stockTotal", { n: totals[n.dataset.stock] || 0 }); });
  async function load() {
    box.innerHTML = spinner();
    try {
      const r = await get("/products" + (status ? "?status=" + status : ""));
      box.innerHTML = r.products.length ? r.products.map((p) => `
        <a class="card prod-card" href="#/products/${p.id}">
          ${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : `<div class="ph-none">${esc(t("noPhoto"))}</div>`}
          <div class="pc-body"><strong>${esc(productName(p.names))}</strong>
            <div>${statusBadge(p.status)} <span class="muted small" data-stock="${p.id}"></span></div>
            <div>${esc(money(p.price))}</div></div>
        </a>`).join("") : empty(t("noProducts"));
      if (totals) fill(); else stockTotals().then((s) => { totals = s; fill(); });
    } catch (e) { box.innerHTML = errorBlock(e); }
  }
  $("#pchips", el).onclick = (e) => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    status = b.dataset.s; $$("#pchips .chip", el).forEach((c) => c.setAttribute("aria-pressed", String(c === b))); load();
  };
  await load();
}

const opts = (arr, cur, label) => arr.map((v) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(label(v))}</option>`).join("");
const num = (v) => (String(v).trim() === "" ? 0 : Number(v));

async function editor(el, id, me) {
  const p = id ? await get("/products/" + id) : { names: { ar: "", fr: "", en: "" }, descs: { ar: "", fr: "", en: "" }, cat: "men", type: "sneaker", origin: "local", price: "", was: 0, wholesalePrice: null, tag: "", brand: "abdellis", status: "draft", colors: [], sizes: [38, 42], photos: [] };
  const uploader = me.role === "uploader";
  const lockPrice = uploader && p.status === "published";
  let colors = [...p.colors];
  let tab = "ar";
  const initial = { colors: [...p.colors], sizes: [...p.sizes], status: p.status };

  const f = (name, label, val, extra = "") => `<label class="field"><span>${esc(label)}</span><input name="${name}" value="${esc(val ?? "")}" ${extra}></label>`;
  el.innerHTML = `
    <a class="back" href="#/products">${esc(t("back"))}</a>
    <h2>${esc(id ? productName(p.names) : t("newProduct"))}</h2>
    ${id ? `<p>${statusBadge(p.status)}</p>` : `<p class="muted">${esc(t("draftNote"))}</p>`}
    <section class="card"><h3>${esc(t("photos"))}</h3><div id="photos"></div></section>
    <form id="pform" novalidate>
      <section class="card">
        <h3>${esc(t("basics"))}</h3>
        ${f("name_ar", t("nameAr"), p.names.ar, 'dir="rtl" lang="ar"')}${f("name_fr", t("nameFr"), p.names.fr, 'dir="ltr" lang="fr"')}${f("name_en", t("nameEn"), p.names.en, 'dir="ltr" lang="en"')}
        ${f("price", t("price"), p.price, `type="number" inputmode="numeric" min="0" step="1" ${lockPrice ? "disabled" : ""}`)}
        ${f("was", t("was"), p.was || "", `type="number" inputmode="numeric" min="0" step="1" ${lockPrice ? "disabled" : ""}`)}
        ${lockPrice ? `<p class="muted small">${esc(t("priceLocked"))}</p>` : ""}
      </section>
      <section class="card">
        <h3>${esc(t("colorsSizes"))}</h3>
        <div class="chips wrap" id="colorChips"></div>
        <div class="addrow"><input id="newColor" placeholder="${esc(t("otherColor"))}" maxlength="30" aria-label="${esc(t("otherColor"))}"><button type="button" class="btn btn-ghost" id="addColor">+</button></div>
        <div class="row2">
          ${f("smin", t("sizeFrom"), p.sizes[0] || "", 'type="number" inputmode="numeric" min="15" max="50"')}
          ${f("smax", t("sizeTo"), p.sizes[1] || "", 'type="number" inputmode="numeric" min="15" max="50"')}
        </div>
        <div class="row2">
          <label class="field"><span>${esc(t("category"))}</span><select name="cat">${opts(CATS, p.cat, (v) => t("cat_" + v))}</select></label>
          <label class="field"><span>${esc(t("type"))}</span><select name="type">${opts(TYPES, p.type, (v) => t("type_" + v))}</select></label>
        </div>
        <div class="row2">
          <label class="field"><span>${esc(t("origin"))}</span><select name="origin">${opts(ORIGINS, p.origin, (v) => t("origin_" + v))}</select></label>
          <label class="field"><span>${esc(t("tag"))}</span><select name="tag">${opts(TAGS, p.tag, (v) => (v ? t("tag_" + v) : "-"))}</select></label>
        </div>
        <label class="field"><span>${esc(t("brand"))}</span><select name="brand">${opts(BRANDS, p.brand, (v) => (v === "abdellis" ? "Abdellis" : "Mamlakat Asaka"))}</select></label>
        ${uploader ? "" : `<label class="field"><span>${esc(t("wholesalePrice"))}</span><input name="wholesale" type="number" inputmode="numeric" min="0" step="1" value="${esc(p.wholesalePrice ?? "")}"></label>`}
      </section>
      <section class="card">
        <h3>${esc(t("descriptions"))}</h3>
        <div class="chips" id="dtabs">${["ar", "fr", "en"].map((l) => `<button type="button" class="chip" data-l="${l}" aria-pressed="${l === tab}">${l === "ar" ? "العربية" : l === "fr" ? "Français" : "English"}</button>`).join("")}</div>
        ${["ar", "fr", "en"].map((l) => `<textarea name="desc_${l}" rows="5" data-d="${l}" dir="${l === "ar" ? "rtl" : "ltr"}" ${l === tab ? "" : "hidden"}>${esc(p.descs[l] || "")}</textarea>`).join("")}
      </section>
      ${uploader ? "" : `<section class="card"><label class="field"><span>${esc(t("status"))}</span><select name="status">${opts(["draft", "published", "archived"], p.status, (v) => t("ps_" + v))}</select></label></section>`}
      <div class="savebar">
        <button class="btn btn-red btn-block" type="submit" id="saveBtn">${esc(id ? t("save") : t("createProduct"))}</button>
        ${id && !uploader && p.status !== "published" ? `<button class="btn btn-ghost btn-block" type="button" id="pubBtn">${esc(t("publish"))}</button>` : ""}
      </div>
    </form>
    ${id ? `<section class="card"><h3>${esc(t("stockTitle"))}</h3><div id="stockGrid"></div></section>` : ""}`;

  const form = $("#pform", el);
  const photosCtl = mountPhotos($("#photos", el), { productId: id, photos: p.photos, getColors: () => colors });

  function drawColors() {
    const all = [...new Set([...PRESET_COLORS, ...colors])];
    $("#colorChips", el).innerHTML = all.map((c) => `<button type="button" class="chip" data-c="${esc(c)}" aria-pressed="${colors.includes(c)}">${esc(colorLabel(c))}</button>`).join("");
  }
  drawColors();
  $("#colorChips", el).onclick = (e) => {
    const b = e.target.closest("[data-c]"); if (!b) return;
    const c = b.dataset.c; colors = colors.includes(c) ? colors.filter((x) => x !== c) : [...colors, c];
    drawColors(); photosCtl.redraw();
  };
  $("#addColor", el).onclick = () => {
    const i = $("#newColor", el), v = i.value.trim().toLowerCase();
    if (!/^[a-z0-9_-]{1,30}$/.test(v)) { toast(t("colorHint"), "err"); return; }
    if (!colors.includes(v)) colors.push(v);
    i.value = ""; drawColors(); photosCtl.redraw();
  };
  $("#dtabs", el).onclick = (e) => {
    const b = e.target.closest("[data-l]"); if (!b) return;
    $$("#dtabs .chip", el).forEach((c) => c.setAttribute("aria-pressed", String(c === b)));
    $$("[data-d]", el).forEach((ta) => { ta.hidden = ta.dataset.d !== b.dataset.l; });
  };

  function collect() {
    const v = (n) => form.elements[n]?.value ?? "";
    let ar = v("name_ar").trim(), fr = v("name_fr").trim();
    if (!ar && !fr) return { error: "nameRequired", field: "name_ar" };
    ar = ar || fr; fr = fr || ar;
    if (!colors.length) return { error: "colorRequired" };
    const smin = Number(v("smin")), smax = Number(v("smax"));
    if (!Number.isInteger(smin) || !Number.isInteger(smax) || smin < 15 || smax > 50 || smin > smax) return { error: "sizeInvalid", field: "smin" };
    if (v("price").trim() === "" && !lockPrice) return { error: "priceRequired", field: "price" };
    const b = {
      names: { ar, fr, en: v("name_en").trim() },
      descs: { ar: v("desc_ar"), fr: v("desc_fr"), en: v("desc_en") },
      cat: v("cat"), type: v("type"), origin: v("origin"), tag: v("tag"), brand: v("brand"),
    };
    if (!lockPrice) { b.price = num(v("price")); b.was = num(v("was")); }
    if (!uploader && v("wholesale").trim() !== "") b.wholesalePrice = num(v("wholesale"));
    if (!uploader) b.status = v("status");
    const sizes = [smin, smax];
    if (!id || colors.join() !== initial.colors.join() || sizes.join() !== initial.sizes.join()) { b.colors = colors; b.sizes = sizes; }
    return { body: b };
  }

  async function save(btn, forceStatus) {
    const r = collect();
    if (r.error) { toast(t("err_" + r.error), "err"); if (r.field) form.elements[r.field]?.focus(); return; }
    if (forceStatus) r.body.status = forceStatus;
    await busy(btn, async () => {
      try {
        if (!id) {
          const created = await post("/products", r.body);
          if (photosCtl.pendingCount()) {
            toast(t("uploading"));
            const failed = await photosCtl.uploadPending(created.id);
            if (failed) toast(t("photosFailed"), "err"); else toast(t("saved"));
          } else toast(t("saved"));
          location.hash = "#/products/" + created.id;
        } else {
          if (r.body.status === initial.status) delete r.body.status;
          await patch("/products/" + id, r.body);
          toast(t("saved"));
          await editor(el, id, me);
        }
      } catch (e) { toastError(e); }
    });
  }
  form.onsubmit = (e) => { e.preventDefault(); save($("#saveBtn", el)); };
  $("#pubBtn", el)?.addEventListener("click", (e) => save(e.currentTarget, "published"));
  if (id) mountStockGrid($("#stockGrid", el), id, me).catch((e) => { $("#stockGrid", el).innerHTML = errorBlock(e); });
}
