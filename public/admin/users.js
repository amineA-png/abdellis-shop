// Staff accounts (owner): list, add, edit name / role / store, enable/disable, reset password, delete.
import { get, post, patch, del } from "./api.js";
import { t } from "./i18n.js";
import { esc, $, $$, toast, toastError, busy, promptBox, confirmBox, loadStores, storeName } from "./ui.js";

const ROLES = ["uploader", "manager", "owner"];

/** Active stores first, then retail before wholesale, then by name. */
const sortStores = (stores) =>
  [...stores].sort((a, b) => (b.active - a.active) || ((a.kind === "wholesale") - (b.kind === "wholesale")) || storeName(a).localeCompare(storeName(b)));
/** Store name, with "· Gros" / "· جملة" for wholesale and "· Désactivé" for switched-off stores. */
const storeLabel = (s) => storeName(s) + (s.kind === "wholesale" ? " · " + t("kind_wholesale") : "") + (s.active === false ? " · " + t("inactive") : "");
const storeOpts = (stores, selected) => stores.map((s) => `<option value="${esc(s.id)}"${s.id === selected ? " selected" : ""}>${esc(storeLabel(s))}</option>`).join("");
const roleOpts = (selected) => ROLES.map((r) => `<option value="${r}"${r === selected ? " selected" : ""}>${esc(t("role_" + r))}</option>`).join("");

function userCard(u, me, stores) {
  const self = u.id === me.id;
  const st = u.storeId ? stores.find((s) => s.id === u.storeId) || { id: u.storeId, nameFr: u.storeId, nameAr: u.storeId } : null;
  return `
    <div class="card" data-id="${u.id}" id="user-${u.id}">
      <div class="rc-top"><strong>${esc(u.name)}${self ? ` <span class="muted small">(${esc(t("you"))})</span>` : ""}</strong><span class="badge ${u.active ? "st-confirmed" : "st-cancelled"}">${esc(t(u.active ? "active" : "inactive"))}</span></div>
      <div class="muted" dir="ltr">${esc(u.email)}</div>
      <div>${esc(t("role_" + u.role))}${st ? " · " + esc(storeLabel(st)) : ""}</div>
      <div class="row2">
        <button class="btn btn-ghost" type="button" data-edit aria-expanded="false" aria-controls="uedit-${u.id}">${esc(t("edit"))}</button>
        <button class="btn btn-ghost" type="button" data-pw>${esc(t("resetPassword"))}</button>
        ${self ? "" : `<button class="btn btn-ghost" type="button" data-toggle>${esc(t(u.active ? "deactivate" : "activate"))}</button>
        <button class="btn btn-danger" type="button" data-del>${esc(t("delete"))}</button>`}
      </div>
      <form class="uedit" id="uedit-${u.id}" hidden novalidate>
        <label class="field"><span>${esc(t("fullName"))}</span><input name="name" value="${esc(u.name)}" maxlength="100" required></label>
        <label class="field"><span>${esc(t("role"))}</span><select name="role"${self ? " disabled" : ""}>${roleOpts(u.role)}</select></label>
        ${self ? `<p class="muted small">${esc(t("selfRoleHint"))}</p>` : ""}
        <label class="field" data-store${u.role === "manager" ? "" : " hidden"}><span>${esc(t("store"))}</span><select name="storeId">${storeOpts(stores, u.storeId)}</select></label>
        <div class="row2"><button class="btn btn-ghost" type="button" data-cancel>${esc(t("cancelDialog"))}</button><button class="btn btn-red" type="submit">${esc(t("save"))}</button></div>
      </form>
    </div>`;
}

export async function render(el, params, me) {
  const [list, allStores] = await Promise.all([get("/users"), loadStores()]);
  const stores = sortStores(allStores);
  el.innerHTML = `
    <a class="back" href="#/settings">${esc(t("back"))}</a>
    ${list.map((u) => userCard(u, me, stores)).join("")}
    <section class="card"><h3>${esc(t("addUser"))}</h3>
      <form id="uForm" novalidate>
        <label class="field"><span>${esc(t("fullName"))}</span><input name="name" maxlength="100" required></label>
        <label class="field"><span>${esc(t("email"))}</span><input name="email" type="email" inputmode="email" autocapitalize="none" dir="ltr" required></label>
        <label class="field"><span>${esc(t("password"))} (${esc(t("min10"))})</span><input name="password" type="text" autocomplete="off" dir="ltr" required></label>
        <label class="field"><span>${esc(t("role"))}</span><select name="role">${roleOpts("uploader")}</select></label>
        <label class="field" id="storeField" hidden><span>${esc(t("store"))}</span><select name="storeId">${storeOpts(stores, "")}</select></label>
        <button class="btn btn-red btn-block" type="submit">${esc(t("create"))}</button>
      </form></section>`;

  const rerender = () => render(el, params, me);
  const cardOf = (id) => $(`#user-${id}`, el);

  /** Opens a user's edit form, optionally preset to a role and store (after "email already used"). */
  function openEdit(id, preset) {
    const card = cardOf(id);
    if (!card) return false;
    const form = $("form", card), btn = $("[data-edit]", card);
    if (preset && !form.elements.role.disabled) {
      form.elements.role.value = preset.role;
      if (preset.role === "manager" && preset.storeId) form.elements.storeId.value = preset.storeId;
      $("[data-store]", form).hidden = form.elements.role.value !== "manager";
    }
    form.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    if (preset) {
      $$(".card.hl", el).forEach((c) => c.classList.remove("hl"));
      card.classList.add("hl");
      card.scrollIntoView({ block: "center", behavior: "smooth" });
      (form.elements.role.disabled ? form.elements.name : form.elements.role).focus({ preventScroll: true });
    } else {
      form.elements.name.focus({ preventScroll: true });
      form.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
    return true;
  }

  $$("[data-id]", el).forEach((card) => {
    const id = Number(card.dataset.id), u = list.find((x) => x.id === id), self = id === me.id;
    const form = $("form", card), editBtn = $("[data-edit]", card);
    const closeEdit = () => { form.hidden = true; editBtn.setAttribute("aria-expanded", "false"); card.classList.remove("hl"); };
    editBtn.addEventListener("click", () => (form.hidden ? openEdit(id) : closeEdit()));
    $("[data-cancel]", form).addEventListener("click", () => { form.reset(); $("[data-store]", form).hidden = u.role !== "manager"; closeEdit(); editBtn.focus(); });
    form.elements.role.addEventListener("change", () => {
      $("[data-store]", form).hidden = form.elements.role.value !== "manager";
      form.scrollIntoView({ block: "nearest", behavior: "smooth" }); // the store field pushes Save down
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const f = form.elements;
      const body = { name: f.name.value.trim() };
      if (!body.name) { toast(t("err_invalid"), "err"); f.name.focus(); return; }
      if (!self) { body.role = f.role.value; body.storeId = body.role === "manager" ? f.storeId.value : null; }
      busy(form.querySelector("button[type=submit]"), async () => {
        try { await patch("/users/" + id, body); toast(t("saved")); await rerender(); } catch (ex) { toastError(ex); }
      });
    });

    $("[data-toggle]", card)?.addEventListener("click", (e) => {
      const b = e.currentTarget;
      busy(b, async () => { try { await patch("/users/" + id, { active: !u.active }); await rerender(); } catch (ex) { toastError(ex); } });
    });
    $("[data-pw]", card).addEventListener("click", async () => {
      const pw = await promptBox(t("newPassword") + " (" + t("min10") + ")");
      if (pw === null) return;
      if (pw.length < 10) { toast(t("err_passwordShort"), "err"); return; }
      try { await patch("/users/" + id, { password: pw }); toast(t("saved")); } catch (ex) { toastError(ex); }
    });
    $("[data-del]", card)?.addEventListener("click", async (e) => {
      const b = e.currentTarget;
      if (!(await confirmBox(t("confirmDeleteUser", { name: u.name }), t("delete")))) return;
      busy(b, async () => { try { await del("/users/" + id); toast(t("deleted")); await rerender(); } catch (ex) { toastError(ex); } });
    });
  });

  const form = $("#uForm", el);
  form.elements.role.onchange = () => { $("#storeField", el).hidden = form.elements.role.value !== "manager"; };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = form.elements;
    if (f.password.value.length < 10) { toast(t("err_passwordShort"), "err"); return; }
    const body = { name: f.name.value.trim(), email: f.email.value.trim(), password: f.password.value, role: f.role.value, storeId: f.role.value === "manager" ? f.storeId.value : null };
    busy(form.querySelector("button[type=submit]"), async () => {
      try {
        await post("/users", body);
        toast(t("saved")); await rerender();
      } catch (ex) {
        // The account already exists: open it for editing, preset to the role / store just chosen, instead of failing.
        if (ex.status === 409 && Number.isInteger(ex.data?.id) && openEdit(ex.data.id, { role: body.role, storeId: body.storeId })) toast(t("userExists"), "err");
        else toastError(ex);
      }
    });
  };
}
