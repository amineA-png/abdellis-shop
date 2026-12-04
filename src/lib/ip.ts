/**
 * Rate-limit key for a client address (cf-connecting-ip): an IPv4 address as is; an IPv6 address cut to its /64,
 * because one subscriber usually holds a whole /64 and could otherwise rotate addresses freely.
 * IPv4-mapped IPv6 (::ffff:a.b.c.d) counts as the IPv4 address. Anything unparsable is used verbatim.
 */
export function ipBucket(raw: string | null | undefined): string {
  const ip = String(raw ?? "").trim().toLowerCase();
  if (!ip) return "unknown";
  if (!ip.includes(":")) return ip;
  const g = expand(ip);
  if (!g) return ip;
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join(".");
  return g.slice(0, 4).map((x) => x.toString(16)).join(":") + "::/64";
}

/** The 8 hextets of an IPv6 address (with optional embedded IPv4 tail), or null. */
function expand(ip: string): number[] | null {
  let s = ip.replace(/%.*$/, ""); // zone id
  const v4 = s.match(/(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const b = v4.slice(1).map(Number);
    if (b.some((x) => x > 255)) return null;
    s = s.slice(0, v4.index) + ((b[0] << 8) | b[1]).toString(16) + ":" + ((b[2] << 8) | b[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const part = (h: string) => (h ? h.split(":") : []);
  const head = part(halves[0]);
  const tail = halves.length === 2 ? part(halves[1]) : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  const all = [...head, ...Array(halves.length === 2 ? fill : 0).fill("0"), ...tail];
  if (!all.every((x) => /^[0-9a-f]{1,4}$/.test(x))) return null;
  return all.map((x) => parseInt(x, 16));
}
