// Stock: per-store grid (colour x size) with absolute quantities. mountStockGrid is also used by the product editor.
import { get, put } from "./api.js";
import { t, colorName } from "./i18n.js";
import { esc, $, $$, toast, toastError, busy, spinner, errorBlock, empty, loadStores, storeOptions, productName } from "./ui.js";

/** Draws the store picker + grid for one product into el. */
export async function mountStockGrid(el, productId, me) {
  const stores = await loadStores();
  let store = me.role === "manager" ? me.storeId : (stores.find((s) => s.active)?.id || stores[0]?.id);
  el.innerHTML = `
    ${stores.length > 1 ? `<label class="field"><span>${esc(t("store"))}</span><select id="gStore">${storeOptions(stores, store)}</select></label>` : ""}
    <div id="gBody">${spinner()}</div>`;
  const body = $("#gBody", el);

  async function load() {
    body.innerHTML = spinner();
    try {
      const r = await get(`/stock?store=${encodeURIComponent(store)}&product=${productId}`);
      if (!r.rows.length) { body.innerHTML = empty(t("noVariants")); return; }
      const byColor = new Map();
      for (const x of r.rows) { if (!byColor.has(x.color)) byColor.set(x.color, []); byColor.get(x.color).push(x); }
      // Staff edit the shelf count: available online (qty) + pairs held by open orders (reserved). The server subtracts them again.
      body.innerHTML = `<p class="muted small">${esc(t("shelfHelp"))}</p>` + [...byColor].map(([color, rows]) => `
        <fieldset class="colorblock"><legend>${esc(colorName(color))}</legend>
          <div class="sizes">${rows.map((x) => {
            const shelf = x.qty + (x.reserved || 0);
            return `<label class="cell"><span>${esc(x.size)}</span><input type="number" inputmode="numeric" min="0" max="99999" step="1" value="${esc(shelf)}" data-orig="${esc(shelf)}" data-sku="${esc(x.sku)}" aria-label="${esc(colorName(color) + " " + x.size)}"><small class="sku" dir="ltr">${esc(x.sku)}</small>${x.reserved ? `<small class="muted cell-hint">${esc(t("shelfHint", { a: x.qty, r: x.reserved }))}</small>` : ""}</label>`;
          }).join("")}</div>
        </fieldset>`).join("") +
        `<button class="btn btn-red btn-block" id="gSave">${esc(t("saveStock"))}</button>`;
      $("#gSave", body).onclick = (e) => busy(e.currentTarget, async () => {
        const rows = [];
        for (const i of $$("input[data-sku]", body)) {
          const v = i.value.trim() === "" ? 0 : Number(i.value);
          if (!Number.isInteger(v) || v < 0 || v > 99999) { i.focus(); toast(t("err_invalid"), "err"); return; }
          // Only changed cells (shelf numbers): the server derives the online quantity from the reservations at write time.
          if (v !== Number(i.dataset.orig)) rows.push({ sku: i.dataset.sku, qty: v });
        }
        if (!rows.length) { toast(t("saved")); return; }
        try { await put("/stock", { storeId: store, rows }); toast(t("saved")); await load(); } catch (e2) { toastError(e2); }
      });
    } catch (e) { body.innerHTML = errorBlock(e); }
  }
  $("#gStore", el)?.addEventListener("change", (e) => { store = e.target.value; load(); });
  await load();
}

export async function render(el, params, me) {
  const [prods, stores] = await Promise.all([get("/products"), loadStores()]);
  const list = prods.products;
  el.innerHTML = `
    <a class="btn btn-ghost btn-block" href="#/import">${esc(t("importTitle"))}</a>
    ${list.length ? `<label class="field"><span>${esc(t("product"))}</span><select id="sProd">${list.map((p) => `<option value="${p.id}">${esc(productName(p.names))}</option>`).join("")}</select></label><div id="sGrid"></div>` : empty(t("noProducts"))}`;
  if (!list.length || !stores.length) return;
  const grid = $("#sGrid", el);
  const show = () => mountStockGrid(grid, Number($("#sProd", el).value), me);
  $("#sProd", el).onchange = show;
  await show();
}
