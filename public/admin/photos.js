// Product photos: camera + gallery pickers, in-browser resize (max 1600 px, JPEG 0.82), one-by-one upload, reorder, delete.
import { api, patch, del } from "./api.js";
import { t, errorText } from "./i18n.js";
import { esc, $, $$, confirmBox, toast, toastError, busy } from "./ui.js";

const MAX_SIDE = 1600, QUALITY = 0.82;

export async function resizeImage(file) {
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch (e) {
    bmp = await new Promise((ok, no) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error("decode")); }; img.src = url;
    });
  }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", QUALITY));
  if (!blob) throw new Error("encode");
  return blob;
}

/** opts: { productId|null, photos: [], getColors: () => string[] }. Returns { uploadPending(productId), pendingCount() }. */
export function mountPhotos(el, opts) {
  let productId = opts.productId;
  const photos = [...(opts.photos || [])];
  const pending = []; // { blob, url, state: ready|uploading|error, err }
  let seq = 0, curColor = "";

  function draw() {
    const colors = opts.getColors();
    el.innerHTML = `
      <div class="row2">
        <label class="btn btn-red" tabindex="0">${esc(t("takePhoto"))}<input type="file" accept="image/*" capture="environment" multiple hidden data-pick></label>
        <label class="btn btn-ghost" tabindex="0">${esc(t("fromGallery"))}<input type="file" accept="image/*" multiple hidden data-pick></label>
      </div>
      ${colors.length ? `<label class="field"><span>${esc(t("photoColor"))}</span><select data-color><option value="">${esc(t("anyColor"))}</option>${colors.map((c) => `<option value="${esc(c)}"${c === curColor ? " selected" : ""}>${esc(t("c_" + c) === "c_" + c ? c : t("c_" + c))}</option>`).join("")}</select></label>` : ""}
      <div class="photo-list">
        ${photos.map((p, i) => `
          <div class="photo-row" data-id="${p.id}">
            <img src="${esc(p.url)}" alt="">
            <div class="photo-meta">${i === 0 ? `<span class="badge st-confirmed">${esc(t("mainPhoto"))}</span>` : ""}${p.color ? `<span class="muted small">${esc(p.color)}</span>` : ""}</div>
            <div class="photo-btns">
              <button class="icon-btn" data-up ${i === 0 ? "disabled" : ""} aria-label="${esc(t("moveUp"))}">▲</button>
              <button class="icon-btn" data-down ${i === photos.length - 1 ? "disabled" : ""} aria-label="${esc(t("moveDown"))}">▼</button>
              <button class="icon-btn danger" data-del aria-label="${esc(t("delete"))}">✕</button>
            </div>
          </div>`).join("")}
        ${pending.map((p) => `
          <div class="photo-row pending" data-pend="${p.n}">
            <img src="${esc(p.url)}" alt="">
            <div class="photo-meta"><span class="${p.state === "error" ? "err-text" : "muted"}">${esc(p.state === "uploading" ? t("uploading") : p.state === "error" ? p.err : productId ? t("waiting") : t("willUpload"))}</span></div>
            <div class="photo-btns"><button class="icon-btn danger" data-rm aria-label="${esc(t("delete"))}" ${p.state === "uploading" ? "disabled" : ""}>✕</button></div>
          </div>`).join("")}
      </div>
      ${pending.some((p) => p.state === "error") && productId ? `<button class="btn btn-ghost btn-block" data-retry>${esc(t("retry"))}</button>` : ""}`;
    $("[data-color]", el)?.addEventListener("change", (e) => { curColor = e.target.value; });
    $$("[data-pick]", el).forEach((inp) => inp.addEventListener("change", () => onPick(inp)));
    $$("label.btn", el).forEach((l) => l.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); l.querySelector("input").click(); } }));
    $("[data-retry]", el)?.addEventListener("click", () => api_uploadPending());
    $$("[data-rm]", el).forEach((b) => b.addEventListener("click", () => {
      const n = Number(b.closest("[data-pend]").dataset.pend); const i = pending.findIndex((p) => p.n === n);
      if (i > -1) { URL.revokeObjectURL(pending[i].url); pending.splice(i, 1); draw(); }
    }));
    $$("[data-up],[data-down]", el).forEach((b) => b.addEventListener("click", () => move(Number(b.closest("[data-id]").dataset.id), b.hasAttribute("data-up") ? -1 : 1)));
    $$("[data-del]", el).forEach((b) => b.addEventListener("click", () => remove(Number(b.closest("[data-id]").dataset.id), b)));
  }

  async function onPick(inp) {
    const files = [...inp.files]; inp.value = "";
    const color = curColor;
    for (const f of files) {
      try {
        const blob = await resizeImage(f);
        pending.push({ n: ++seq, blob, color, url: URL.createObjectURL(blob), state: "ready", err: "" });
      } catch (e) { toast(t("err_unsupported_type"), "err"); }
    }
    draw();
    if (productId) await api_uploadPending();
  }

  async function api_uploadPending(id = productId) {
    if (!id) return 0;
    productId = id;
    let failed = 0;
    for (const p of [...pending]) {
      if (p.state === "uploading") continue;
      p.state = "uploading"; draw();
      const fd = new FormData();
      fd.append("file", p.blob, "photo.jpg");
      if (p.color) fd.append("color", p.color);
      try {
        const r = await api("POST", `/products/${id}/photos`, fd);
        photos.push(r);
        URL.revokeObjectURL(p.url); pending.splice(pending.indexOf(p), 1);
      } catch (e) { p.state = "error"; p.err = errorText(e); failed++; }
      draw();
    }
    return failed;
  }

  async function move(id, dir) {
    const i = photos.findIndex((p) => p.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= photos.length) return;
    [photos[i], photos[j]] = [photos[j], photos[i]];
    draw();
    try { await patch("/photos/order", { productId, ids: photos.map((p) => p.id) }); }
    catch (e) { [photos[i], photos[j]] = [photos[j], photos[i]]; draw(); toastError(e); }
  }

  async function remove(id, btn) {
    if (!(await confirmBox(t("confirmDeletePhoto"), t("delete")))) return;
    await busy(btn, async () => {
      try { await del("/photos/" + id); photos.splice(photos.findIndex((p) => p.id === id), 1); draw(); }
      catch (e) { toastError(e); }
    });
  }

  draw();
  return { uploadPending: api_uploadPending, pendingCount: () => pending.length, redraw: draw };
}
