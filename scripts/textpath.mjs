// Text -> one SVG path, shaped with HarfBuzz (correct Arabic joining). Used only by build-logos.mjs.
// Needs harfbuzzjs, which is not a project dependency: run  npm i --no-save harfbuzzjs  (or set HB_MODULE to its path).
import { readFileSync } from "node:fs";

let hb = null;
export async function loadHb() {
  if (hb) return hb;
  const mod = await import(process.env.HB_MODULE || "harfbuzzjs");
  hb = mod.default && mod.default.Blob ? mod.default : mod;
  if (hb.ready) await hb.ready;
  return hb;
}

const fonts = new Map();
function font(file) {
  if (!fonts.has(file)) {
    const blob = new hb.Blob(readFileSync(file));
    const face = new hb.Face(blob, 0);
    const f = new hb.Font(face);
    fonts.set(file, { font: f, upem: face.upem, face });
  }
  return fonts.get(file);
}

const r = (n) => Math.round(n * 100) / 100;
/** Moves/scales an absolute glyph path (font units, y up) to x0,y0 (baseline) at scale s (y down). */
function place(d, x0, y0, s) {
  const tok = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || [];
  let out = "", nums = [];
  const flush = () => { for (let i = 0; i < nums.length; i += 2) out += (i ? " " : "") + r(x0 + nums[i] * s) + " " + r(y0 - nums[i + 1] * s); nums = []; };
  for (const t of tok) {
    if (/[A-Z]/i.test(t)) { flush(); out += t.toUpperCase(); }
    else nums.push(parseFloat(t));
  }
  flush();
  return out;
}

/**
 * Shape `text` with the font file, size in px (em), letter spacing in em.
 * Returns { d, width, glyphs:[{x, adv}] } with the baseline at y=0, starting at x=0.
 */
export function shape(file, text, size, tracking = 0, dir) {
  const { font: f, upem } = font(file);
  const buf = new hb.Buffer();
  buf.addText(text);
  if (dir) buf.setDirection(dir);
  buf.guessSegmentProperties();
  hb.shape(f, buf);
  const infos = buf.getGlyphInfos(), pos = buf.getGlyphPositions();
  const s = size / upem, tr = tracking * size;
  let x = 0, d = "";
  const glyphs = [];
  infos.forEach((g, i) => {
    const p = pos[i];
    const path = f.glyphToPath(g.codepoint);
    if (path) d += place(path, x + p.xOffset * s, -p.yOffset * s, s);
    glyphs.push({ x, adv: p.xAdvance * s });
    x += p.xAdvance * s + tr;
  });
  buf.destroy && buf.destroy();
  return { d, width: x - tr, glyphs };
}

export function translate(d, dx, dy) {
  const tok = d.match(/[MLQCZ]|-?\d*\.?\d+(?:e-?\d+)?/gi) || [];
  let out = "", nums = [];
  const flush = () => { for (let i = 0; i < nums.length; i += 2) out += (i ? " " : "") + r(nums[i] + dx) + " " + r(nums[i + 1] + dy); nums = []; };
  for (const t of tok) { if (/[A-Z]/i.test(t)) { flush(); out += t.toUpperCase(); } else nums.push(parseFloat(t)); }
  flush();
  return out;
}
