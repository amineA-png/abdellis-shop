import { post } from "./api.js";
import { t, getLang } from "./i18n.js";
import { esc, busy } from "./ui.js";

export function renderLogin(el, { message, onLogin, onLang }) {
  el.innerHTML = `
    <main class="login">
      <button class="icon-btn lang login-lang" id="loginLang">${getLang() === "ar" ? "FR" : "عربي"}</button>
      <div class="login-card">
        <div class="brand">ABDELLI’S</div>
        <h1>${esc(t("loginTitle"))}</h1>
        <p class="alert err" id="loginErr" role="alert" ${message ? "" : "hidden"}>${esc(message || "")}</p>
        <form id="loginForm" novalidate>
          <label class="field"><span>${esc(t("email"))}</span><input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" required></label>
          <label class="field"><span>${esc(t("password"))}</span><input name="password" type="password" autocomplete="current-password" required></label>
          <button class="btn btn-red btn-block" type="submit">${esc(t("login"))}</button>
        </form>
      </div>
    </main>`;
  el.querySelector("#loginLang").onclick = onLang;
  const form = el.querySelector("#loginForm");
  const err = el.querySelector("#loginErr");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    err.hidden = true;
    await busy(form.querySelector("button"), async () => {
      try {
        await post("/login", { email: String(fd.get("email")).trim(), password: String(fd.get("password")) });
        onLogin();
      } catch (ex) {
        err.textContent = ex.status === 401 ? t("loginBad") : ex.status === 429 ? t("loginLocked") : ex.status === 0 ? t("err_network") : t("err_generic");
        err.hidden = false;
      }
    });
  };
}
