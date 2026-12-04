import { Hono } from "hono";
import type { Env } from "../env";

export const photos = new Hono<{ Bindings: Env }>();

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

// Public: only product photos and seed images. Everything else in the bucket (receipts/ above all) is private.
// seed/<file> falls back to the static img/<file> until real photos are uploaded.
photos.get("/photos/:key{.+}", async (c) => {
  const key = c.req.param("key");
  const isProduct = key.startsWith("products/");
  const isSeed = key.startsWith("seed/");
  if (!isProduct && !isSeed) return c.notFound();
  const obj = await c.env.PHOTOS.get(key);
  if (obj) {
    const type = obj.httpMetadata?.contentType;
    if (!type || !(IMAGE_TYPES as readonly string[]).includes(type)) {
      obj.body.cancel();
      return c.notFound();
    }
    return new Response(obj.body, {
      headers: {
        "content-type": type,
        etag: obj.httpEtag,
        "x-content-type-options": "nosniff",
        "cache-control": isProduct ? "public, max-age=31536000, immutable" : "public, max-age=3600",
      },
    });
  }
  if (isSeed && !key.slice(5).includes("/")) {
    const res = await c.env.ASSETS.fetch(new URL("/img/" + key.slice(5), c.req.url));
    if (res.ok) return res;
  }
  return c.notFound();
});
