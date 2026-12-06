// Admin strings. Arabic (default, RTL) and French are complete; English is not offered in the admin.
import { AR, FR, EN } from "./strings.js";

const DICT = { ar: AR, fr: FR, en: EN };
const KEY = "abdellis-admin-lang";
let lang = "ar";
try { const s = localStorage.getItem(KEY); if (s === "fr" || s === "ar") lang = s; } catch (e) { /* private mode */ }

export const getLang = () => lang;
export function setLang(l) {
  lang = l === "fr" ? "fr" : "ar";
  try { localStorage.setItem(KEY, lang); } catch (e) { /* ignore */ }
}

/** Translate in an explicit language (used for the WhatsApp recap, which follows the order's language). */
export function tl(l, key, vars) {
  let s = DICT[l]?.[key] ?? DICT.fr[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}
export const t = (key, vars) => tl(lang, key, vars);

/** Colour label: the translation of a known colour, else the free-text name staff typed with - and _ shown as spaces. */
export function colorName(c, l = lang) {
  const k = "c_" + c;
  const s = DICT[l]?.[k] ?? DICT.fr[k];
  return s ?? String(c ?? "").replace(/[-_]+/g, " ").trim();
}

const ALIAS = {
  "email already used": "emailUsed",
  "manager needs an existing storeId": "managerStore",
  "you cannot deactivate or demote yourself": "selfDemote",
  "you cannot delete yourself": "selfDelete",
  "last owner": "lastOwner",
  "wholesale cannot sell online": "wholesaleOnline",
  "invalid input": "invalid",
  "not found": "not_found",
  "invalid credentials": "unauthorized",
  "too many attempts, try again later": "too_many_requests",
};
/** User-facing text for a failed API call (ApiError): machine code first, then HTTP status. */
export function errorText(e) {
  if (!e || typeof e.status !== "number") return t("err_generic");
  const byCode = ALIAS[e.code] || e.code;
  if (byCode && DICT.fr["err_" + byCode]) return t("err_" + byCode);
  if (DICT.fr["err_" + e.status]) return t("err_" + e.status);
  if (e.status === 0) return t("err_network");
  return t("err_generic");
}
