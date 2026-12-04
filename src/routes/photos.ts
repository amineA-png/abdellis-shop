import { Hono } from "hono";
import type { Env } from "../env";

export const photos = new Hono<{ Bindings: Env }>();

// Minimal: stream from R2; seed/<file> falls back to the static img/<file> until real photos are uploaded.
photos.get("/photos/:key{.+}", async (c) => {
  const key = c.req.param("key");
  const obj = await c.env.PHOTOS.get(key);
  if (obj) {
    const h = new Headers();
    obj.writeHttpMetadata(h);
    h.set("etag", obj.httpEtag);
    h.set("cache-control", "public, max-age=3600");
    return new Response(obj.body, { headers: h });
  }
  if (key.startsWith("seed/") && !key.slice(5).includes("/")) {
    const res = await c.env.ASSETS.fetch(new URL("/img/" + key.slice(5), c.req.url));
    if (res.ok) return res;
  }
  return c.notFound();
});
