// Thin fetch wrapper for /admin/api/*. Every failure throws ApiError; 401 also tells the shell to show the login.
export class ApiError extends Error {
  constructor(status, code, data) { super(code || String(status)); this.status = status; this.code = code; this.data = data; }
}

export const authEvents = new EventTarget();

export async function api(method, path, body, opts = {}) {
  const init = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) { init.headers["content-type"] = "application/json"; init.body = JSON.stringify(body); }
  let res;
  try { res = await fetch("/admin/api" + path, init); } catch (e) { throw new ApiError(0, "network"); }
  let data = null;
  try { data = await res.json(); } catch (e) { /* empty or non-JSON body */ }
  if (res.ok) return data;
  if (res.status === 401 && !opts.noAuthEvent) authEvents.dispatchEvent(new Event("expired"));
  throw new ApiError(res.status, data && typeof data.error === "string" ? data.error : "", data);
}
export const get = (p) => api("GET", p);
export const post = (p, b) => api("POST", p, b === undefined ? {} : b);
export const put = (p, b) => api("PUT", p, b);
export const patch = (p, b) => api("PATCH", p, b);
export const del = (p) => api("DELETE", p);
