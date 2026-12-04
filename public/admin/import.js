// Stock import from .xlsx / .csv (SheetJS loaded lazily here only). Preview, dry run, then apply.
import { get, post } from "./api.js";
import { t, getLang, colorName } from "./i18n.js";
import { esc, $, toast, toastError, busy, loadStores, storeOptions } from "./ui.js";

const SKU_NAMES = ["sku", "code", "reference", "barcode"];
const QTY_NAMES = ["qty", "quantite", "stock", "الكمية"];
const CHUNK = 5000; // the API accepts at most 5000 rows per request
const norm = (s) => String(s ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Pure: sheet rows (array of arrays) -> { rows:[{line,sku,qty}], error? }. line = spreadsheet row number, 1-based incl. header. */
export function extractRows(aoa, firstRow = 0) {
  let h = -1, si = -1, qi = -1;
  for (let r = 0; r < Math.min(aoa.length, 20) && h < 0; r++) {
    const cells = (aoa[r] || []).map(norm);
    const s = cells.findIndex((c) => SKU_NAMES.includes(c)), q = cells.findIndex((c) => QTY_NAMES.includes(c));
    if (s > -1 && q > -1) { h = r; si = s; qi = q; }
  }
  if (h < 0) return { rows: [], error: "importNoHeader" };
  const rows = [];
  for (let r = h + 1; r < aoa.length; r++) {
    const row = aoa[r] || [];
    const a = row[si], b = row[qi];
    if ((a === undefined || a === null || String(a).trim() === "") && (b === undefined || b === null || String(b).trim() === "")) continue;
    rows.push({ line: firstRow + r + 1, sku: String(a ?? "").trim(), qty: String(b ?? "").trim() });
  }
  return { rows };
}

/**
 * Pure: GET /admin/api/stock rows -> CSV text of the import template (sku, product, colour, size, qty = shelf count).
 * Headers are names extractRows accepts; ";" is the list separator of French/Arabic Excel (the importer sniffs either);
 * the UTF-8 BOM makes Excel show Arabic names. Re-importing it unchanged writes the same numbers back.
 */
export function templateCsv(rows, lang = getLang()) {
  const head = lang === "ar" ? ["sku", "المنتج", "اللون", "المقاس", "الكمية"] : ["sku", "produit", "couleur", "pointure", "quantité"];
  const cell = (v, text) => {
    let s = String(v ?? "");
    if (text && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // a name must never run as a spreadsheet formula
    return /[";,\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [head.map((h) => cell(h)).join(";")];
  for (const r of rows) {
    const name = lang === "ar" ? r.nameAr || r.name : r.name || r.nameAr;
    lines.push([cell(r.sku), cell(name, true), cell(colorName(r.color, lang), true), cell(r.size), cell(r.qty + (r.reserved || 0))].join(";"));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** Cell text verbatim: strings stay as typed (leading zeros, barcodes); numbers use their displayed text when it is plain digits. */
function sheetToRows(X, ws) {
  const rg = X.utils.decode_range(ws["!ref"]);
  const aoa = [];
  for (let r = rg.s.r; r <= rg.e.r; r++) {
    const row = [];
    for (let c = rg.s.c; c <= rg.e.c; c++) {
      const cell = ws[X.utils.encode_cell({ r, c })];
      row.push(!cell ? "" : cell.t === "s" ? String(cell.v) : cell.t === "n" ? (/^\d+$/.test(cell.w || "") ? cell.w : String(cell.v)) : String(cell.w ?? cell.v ?? ""));
    }
    aoa.push(row);
  }
  return { aoa, firstRow: rg.s.r };
}

export async function readFile(file) {
  const X = await import("./vendor/xlsx.mjs");
  const isCsv = /\.(csv|txt)$/i.test(file.name);
  const wb = isCsv ? X.read(await file.text(), { type: "string", raw: true }) : X.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws || !ws["!ref"]) return { aoa: [], firstRow: 0 };
  return sheetToRows(X, ws);
}

export async function render(el, params, me) {
  const stores = await loadStores();
  let store = me.role === "manager" ? me.storeId : stores.find((s) => s.active)?.id || stores[0]?.id;
  let rows = [];
  el.innerHTML = `
    <a class="back" href="#/stock">${esc(t("back"))}</a>
    <p class="muted">${esc(t("importHelp"))}</p>
    ${stores.length > 1 ? `<label class="field"><span>${esc(t("store"))}</span><select id="iStore">${storeOptions(stores, store)}</select></label>` : ""}
    <button class="btn btn-ghost btn-block" id="iTpl" type="button">${esc(t("downloadTemplate"))}</button>
    <p class="muted small">${esc(t("templateHelp"))}</p>
    <label class="btn btn-red btn-block" tabindex="0">${esc(t("chooseFile"))}<input id="iFile" type="file" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden></label>
    <div id="iOut"></div>`;
  const out = $("#iOut", el);
  $("label.btn", el).addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#iFile", el).click(); } });
  $("#iStore", el)?.addEventListener("change", (e) => { store = e.target.value; if (rows.length) dry(); });
  $("#iTpl", el).addEventListener("click", (e) => busy(e.currentTarget, async () => {
    try {
      const r = await get(`/stock?store=${encodeURIComponent(store)}`);
      const url = URL.createObjectURL(new Blob([templateCsv(r.rows)], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url; a.download = `stock-${store}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e2) { toastError(e2); }
  }));

  async function send(dryRun) {
    let updated = 0; const skipped = [];
    for (let i = 0; i < rows.length; i += CHUNK) {
      const r = await post("/import/stock", { storeId: store, rows: rows.slice(i, i + CHUNK), dryRun });
      updated += r.updated; skipped.push(...r.skipped);
    }
    return { updated, skipped };
  }

  function preview() {
    return `<h3>${esc(t("preview"))} (${esc(rows.length)})</h3>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>SKU</th><th>${esc(t("qty"))}</th></tr></thead><tbody>
      ${rows.slice(0, 20).map((r) => `<tr><td>${r.line}</td><td dir="ltr">${esc(r.sku)}</td><td>${esc(r.qty)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  async function dry() {
    out.innerHTML = preview() + `<p class="muted center">${esc(t("checking"))}</p>`;
    try {
      const r = await send(true);
      out.innerHTML = preview() + `
        <div class="card"><p><strong>${esc(t("willUpdate", { n: r.updated }))}</strong></p>
        ${r.skipped.length ? `<p class="err-text">${esc(t("willSkip", { n: r.skipped.length }))}</p>
          <ul class="skips">${r.skipped.slice(0, 200).map((s) => `<li>${esc(t("line"))} ${esc(s.line)} · <span dir="ltr">${esc(s.sku)}</span> · ${esc(t("skip_" + s.reason))}</li>`).join("")}</ul>` : ""}
        ${r.updated ? `<button class="btn btn-red btn-block" id="iGo">${esc(t("doImport"))}</button>` : ""}</div>`;
      $("#iGo", el)?.addEventListener("click", (e) => busy(e.currentTarget, async () => {
        try {
          const done = await send(false);
          out.innerHTML = `<div class="card"><p><strong>${esc(t("imported", { n: done.updated }))}</strong></p>${done.skipped.length ? `<p class="err-text">${esc(t("willSkip", { n: done.skipped.length }))}</p>` : ""}</div>`;
          toast(t("saved"));
        } catch (e2) { toastError(e2); }
      }));
    } catch (e) { out.innerHTML = preview(); toastError(e); }
  }

  $("#iFile", el).addEventListener("change", async (e) => {
    const file = e.target.files[0]; e.target.value = "";
    if (!file) return;
    out.innerHTML = `<p class="muted center">${esc(t("reading"))}</p>`;
    try {
      const { aoa, firstRow } = await readFile(file);
      const r = extractRows(aoa, firstRow);
      if (r.error) { out.innerHTML = `<p class="alert err">${esc(t(r.error))}</p>`; rows = []; return; }
      if (!r.rows.length) { out.innerHTML = `<p class="alert err">${esc(t("importEmpty"))}</p>`; rows = []; return; }
      rows = r.rows;
      await dry();
    } catch (ex) { out.innerHTML = `<p class="alert err">${esc(t("importUnreadable"))}</p>`; }
  });
}
