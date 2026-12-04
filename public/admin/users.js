// Staff accounts (owner): list, add, enable/disable, reset password.
import { get, post, patch } from "./api.js";
import { t } from "./i18n.js";
import { esc, $, $$, toast, toastError, busy, promptBox, loadStores, storeOptions, storeName} from "./ui.js";

export async function render(el, params, me) {
  const [list, stores] = await Promise.all([get("/users"), loadStores()]);
  const retail = stores.filter((s) => s.kind === "retail");
  el.innerHTML = `
    <a class="back" href="#/settings">${esc(t("back"))}</a>
    ${list.map((u) => `
      <div class="card" data-id="${u.id}">
        <div class="rc-top"><strong>${esc(u.name)}</strong><span class="badge ${u.active ? "st-confirmed" : "st-cancelled"}">${esc(t(u.active ? "active" : "inactive"))}</span></div>
        <div class="muted" dir="ltr">${esc(u.email)}</div>
        <div>${esc(t("role_" + u.role))}${u.storeId ? " · " + esc(storeName(stores.find((s) => s.id === u.storeId) || { nameFr: u.storeId })) : ""}</div>
        <div class="row2">
          ${u.id === me.id ? "" : `<button class="btn btn-ghost" data-toggle>${esc(t(u.active ? "deactivate" : "activate"))}</button>`}
          <button class="btn btn-ghost" data-pw>${esc(t("resetPassword"))}</button>
        </div>
      </div>`).join("")}
    <section class="card"><h3>${esc(t("addUser"))}</h3>
      <form id="uForm" novalidate>
        <label class="field"><span>${esc(t("fullName"))}</span><input name="name" required></label>
        <label class="field"><span>${esc(t("email"))}</span><input name="email" type="email" inputmode="email" autocapitalize="none" dir="ltr" required></label>
        <label class="field"><span>${esc(t("password"))} (${esc(t("min10"))})</span><input name="password" type="text" autocomplete="off" dir="ltr" required></label>
        <label class="field"><span>${esc(t("role"))}</span><select name="role">${["uploader", "manager", "owner"].map((r) => `<option value="${r}">${esc(t("role_" + r))}</option>`).join("")}</select></label>
        <label class="field" id="storeField" hidden><span>${esc(t("store"))}</span><select name="storeId">${storeOptions(retail, "")}</select></label>
        <button class="btn btn-red btn-block" type="submit">${esc(t("create"))}</button>
      </form></section>`;
  const form = $("#uForm", el);
  form.elements.role.onchange = () => { $("#storeField", el).hidden = form.elements.role.value !== "manager"; };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = form.elements;
    if (f.password.value.length < 10) { toast(t("err_passwordShort"), "err"); return; }
    busy(form.querySelector("button[type=submit]"), async () => {
      try {
        await post("/users", { name: f.name.value.trim(), email: f.email.value.trim(), password: f.password.value, role: f.role.value, storeId: f.role.value === "manager" ? f.storeId.value : null });
        toast(t("saved")); await render(el, params, me);
      } catch (ex) { toastError(ex); }
    });
  };
  $$("[data-toggle]", el).forEach((b) => b.addEventListener("click", () => {
    const id = Number(b.closest("[data-id]").dataset.id), u = list.find((x) => x.id === id);
    busy(b, async () => { try { await patch("/users/" + id, { active: !u.active }); await render(el, params, me); } catch (ex) { toastError(ex); } });
  }));
  $$("[data-pw]", el).forEach((b) => b.addEventListener("click", async () => {
    const id = Number(b.closest("[data-id]").dataset.id);
    const pw = await promptBox(t("newPassword") + " (" + t("min10") + ")");
    if (pw === null) return;
    if (pw.length < 10) { toast(t("err_passwordShort"), "err"); return; }
    try { await patch("/users/" + id, { password: pw }); toast(t("saved")); } catch (ex) { toastError(ex); }
  }));
}
