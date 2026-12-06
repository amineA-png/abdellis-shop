/* ABDELLI'S brand drawings, shared by the site (window.AbdBrand) and scripts/build-logos.mjs (globalThis.AbdBrand after vm evaluation).
   The millipede is the company symbol: seven red footprints (left, right, left...) growing from tail to head,
   tiny black legs, a green head with antennae. The ladybug is the apostrophe of ABDELLI'S / عبدلي'ز.
   Plain ES5 so it runs on old phones and in Node without a build step. */
(function (root) {
  "use strict";
  var C = { red: "#C4122F", ink: "#161413", cream: "#F6F1E8", green: "#00703C", bug: "#D2232A", wing: "#BFD7EA" };
  var SOLE = "M-9 0C-9-2.6-7.6-3.8-5.4-3.6C-2.8-3.4-1.6-2.4 0.6-3.2C2.8-4 4-5.4 6.4-5.2C8.8-5 9.6-3 9.4-0.8C9.2 2.2 7.6 4.4 4.6 4.6C1.6 4.8-1 4-4 4.1C-7 4.2-9 2.8-9 0Z";
  var TOES = [[11.2, -4.0, 2.1], [12.4, -0.8, 1.55], [12.3, 2.0, 1.3], [11.4, 4.4, 1.08], [9.8, 6.2, 0.9]];
  function f(n) { return (Math.round(n * 100) / 100).toString(); }

  /* Cubic Bezier helpers */
  function bz(p, t) {
    var u = 1 - t;
    return [u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0],
      u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1]];
  }
  function bzd(p, t) {
    var u = 1 - t;
    return [3 * u * u * (p[1][0] - p[0][0]) + 6 * u * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]),
      3 * u * u * (p[1][1] - p[0][1]) + 6 * u * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1])];
  }
  /* Arc-length table so the footprints sit at even steps along the curve */
  function arc(p) {
    var N = 240, L = [0], prev = bz(p, 0), i;
    for (i = 1; i <= N; i++) { var q = bz(p, i / N); L.push(L[i - 1] + Math.hypot(q[0] - prev[0], q[1] - prev[1])); prev = q; }
    return { len: L[N], at: function (s) { // s = distance from start -> t
      var lo = 0, hi = N; while (hi - lo > 1) { var m = (lo + hi) >> 1; if (L[m] < s) lo = m; else hi = m; }
      var seg = L[hi] - L[lo] || 1; return (lo + (s - L[lo]) / seg) / N;
    } };
  }

  /* The symbol's default curve: a rising sweep, like a swoosh, in a 120 x 70 box. */
  var SWEEP = [[6, 40], [30, 70], [74, 66], [104, 25]];

  /**
   * Millipede as SVG markup (no <svg> wrapper).
   * o.curve: cubic Bezier [[x,y]x4] tail -> head. o.n: footprints (7). o.s0/o.s1: footprint scale tail/head.
   * o.color / o.ink / o.head / o.eye: colours. o.legs: draw legs (true). o.cls: add classes for animation.
   * o.gap: space between footprints in units. Returns { svg, segs, head, len }.
   */
  function millipede(o) {
    o = o || {};
    var p = o.curve || SWEEP, n = o.n || 7, s0 = o.s0 == null ? 0.46 : o.s0, s1 = o.s1 == null ? 0.66 : o.s1;
    var col = o.color || C.red, ink = o.ink || C.ink, hc = o.head || C.green, eye = o.eye || C.cream;
    var A = arc(p), hr = o.hr || 5.2;
    var lens = [], tot = 0, k;
    for (k = 0; k < n; k++) { var sk = s0 + (s1 - s0) * k / Math.max(1, n - 1); lens.push(sk * 21.5); tot += sk * 21.5; }
    var room = A.len - hr * 1.6, gap = Math.max(0.6, (room - tot) / Math.max(1, n - 1));
    if (o.gap != null) gap = o.gap;
    var segs = [], s = 0, out = "", legs = "", cls = !!o.cls;
    for (k = 0; k < n; k++) {
      var c = s + lens[k] / 2, t = A.at(c), pt = bz(p, t), d = bzd(p, t), a = Math.atan2(d[1], d[0]) * 180 / Math.PI;
      var sc = s0 + (s1 - s0) * k / Math.max(1, n - 1), flip = k % 2 === 0 ? 1 : -1;
      segs.push({ x: pt[0], y: pt[1], a: a, s: sc, flip: flip, i: k });
      s += lens[k] + gap;
    }
    segs.forEach(function (g) {
      var lw = f(0.62 + 0.42 * g.s), w = g.s * 4.6;
      var leg = '<path class="' + (cls ? "mp-leg mp-l" + g.i : "") + '" d="M-1.2 ' + f(-w * 0.55) + "L-2.4 " + f(-w * 1.18) + "M-1.2 " + f(w * 0.55) + "L-2.4 " + f(w * 1.18) +
        "M2.6 " + f(-w * 0.62) + "L2 " + f(-w * 1.2) + "M2.6 " + f(w * 0.62) + "L2 " + f(w * 1.2) + '" stroke="' + ink + '" stroke-width="' + lw + '" stroke-linecap="round" fill="none"/>';
      var toes = TOES.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + q[2] + '"/>'; }).join("");
    var foot = '<g class="' + (cls ? "mp-foot" : "") + '" transform="scale(' + f(g.s) + " " + f(g.s * g.flip) + ')" fill="' + col + '"><path d="' + SOLE + '"/>' + toes + "</g>";
      var tr = "translate(" + f(g.x) + " " + f(g.y) + ") rotate(" + f(g.a) + ")";
      if (o.legs !== false) legs += '<g transform="' + tr + '"' + (cls ? ' style="--i:' + g.i + '"' : "") + ">" + leg + "</g>";
      out += cls ? '<g class="mp-seg" style="--i:' + g.i + '" transform="' + tr + '"><g class="mp-bob">' + foot + "</g></g>" : '<g transform="' + tr + '">' + foot + "</g>";
    });
    // Head: just past the last footprint, along the curve's end direction
    var last = segs[n - 1], te = A.at(Math.min(A.len, s - gap + hr * 0.9)), hp = bz(p, te), hd = bzd(p, te);
    var ha = Math.atan2(hd[1], hd[0]), cx = hp[0], cy = hp[1];
    var fa = ha * (o.headTilt == null ? 0.45 : o.headTilt), ux = Math.cos(fa), uy = Math.sin(fa), vx = uy, vy = -ux; // forward, "up"
    if (vy > 0) { vx = -vx; vy = -vy; }
    var P = function (u, v) { return f(cx + ux * hr * u + vx * hr * v) + " " + f(cy + uy * hr * u + vy * hr * v); };
    var antd = "M" + P(0.2, 0.86) + "C" + P(0.32, 1.82) + " " + P(0.74, 2.32) + " " + P(1.33, 2.42) +
      "M" + P(0.62, 0.66) + "C" + P(1.04, 1.3) + " " + P(1.58, 1.5) + " " + P(2.08, 1.42);
    var ex = cx + ux * hr * 0.27 + vx * hr * 0.23, ey = cy + uy * hr * 0.27 + vy * hr * 0.23;
    var head = '<g class="' + (cls ? "mp-head" : "") + '"><path class="' + (cls ? "mp-ant" : "") + '" d="' + antd + '" fill="none" stroke="' + ink + '" stroke-width="' + f(hr * 0.24) + '" stroke-linecap="round"/>' +
      '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(hr) + '" fill="' + hc + '"/>' +
      '<circle class="' + (cls ? "mp-eye" : "") + '" cx="' + f(ex) + '" cy="' + f(ey) + '" r="' + f(hr * 0.3) + '" fill="' + eye + '"/></g>';
    return { svg: '<g class="' + (cls ? "mp-legs" : "") + '">' + legs + "</g>" + out + head, segs: segs, head: { x: cx, y: cy, r: hr, a: ha * 180 / Math.PI }, len: A.len, last: last };
  }

  /* Bounding box of a millipede (roughly: footprints + head + antennae) */
  function bounds(m, pad) {
    pad = pad == null ? 3 : pad;
    var xs = [], ys = [];
    m.segs.forEach(function (g) { var r = 13 * g.s; xs.push(g.x - r, g.x + r); ys.push(g.y - r, g.y + r); });
    var h = m.head; xs.push(h.x - h.r * 3, h.x + h.r * 3); ys.push(h.y - h.r * 3, h.y + h.r * 3);
    var x0 = Math.min.apply(null, xs) - pad, y0 = Math.min.apply(null, ys) - pad;
    return [x0, y0, Math.max.apply(null, xs) + pad - x0, Math.max.apply(null, ys) + pad - y0];
  }

  /**
   * Ladybug facing +x, centred on 0,0, about 20 units long. Groups carry classes so CSS can open the shell and flap
   * the wings while it flies (.lb-fly on an ancestor).
   */
  function ladybug(o) {
    o = o || {};
    var red = o.red || C.bug, ink = o.ink || C.ink, wing = o.wing || C.wing;
    var legs = o.legs === false ? "" : '<g class="lb-legs" stroke="' + ink + '" stroke-width="1.1" stroke-linecap="round" fill="none">' +
      '<path d="M3 -4.6L5 -7.6M-1 -5.6L-1.4 -8.8M-5 -4.6L-7.4 -7.4M3 4.6L5 7.6M-1 5.6L-1.4 8.8M-5 4.6L-7.4 7.4"/></g>';
    var wings = o.wings === false ? "" : '<g class="lb-wings" fill="' + wing + '" fill-opacity=".72" stroke="#8fb3cf" stroke-width=".5">' +
      '<path class="lb-wing lb-wing-a" d="M3 -1C-2 -6 -11 -12 -15 -9C-17 -6 -9 -2 3 -1Z"/>' +
      '<path class="lb-wing lb-wing-b" d="M3 1C-2 6 -11 12 -15 9C-17 6 -9 2 3 1Z"/></g>';
    var dotsA = '<circle cx="-1.5" cy="-3.4" r="1.45"/><circle cx="-6" cy="-2.2" r="1.25"/><circle cx="2.8" cy="-2" r="1"/>';
    var dotsB = '<circle cx="-1.5" cy="3.4" r="1.45"/><circle cx="-6" cy="2.2" r="1.25"/><circle cx="2.8" cy="2" r="1"/>';
    var shellA = '<g class="lb-shell lb-shell-a"><path d="M5 0C5 -4.4 1.6 -7 -2.4 -7C-6.8 -7 -9.6 -3.6 -9.6 0Z" fill="' + red + '"/><g fill="' + ink + '">' + dotsA + "</g></g>";
    var shellB = '<g class="lb-shell lb-shell-b"><path d="M5 0C5 4.4 1.6 7 -2.4 7C-6.8 7 -9.6 3.6 -9.6 0Z" fill="' + red + '"/><g fill="' + ink + '">' + dotsB + "</g></g>";
    var body = '<ellipse cx="-2" cy="0" rx="7.2" ry="5.8" fill="' + ink + '"/>';
    var head = '<g class="lb-head"><path d="M4.2 -3.6C7.6 -3.6 9.4 -1.8 9.4 0C9.4 1.8 7.6 3.6 4.2 3.6Z" fill="' + ink + '"/>' +
      '<circle cx="7.4" cy="-1.7" r=".85" fill="#fff"/><circle cx="7.4" cy="1.7" r=".85" fill="#fff"/>' +
      '<path d="M9 -1.6Q11.4 -2.6 12 -4.6M9 1.6Q11.4 2.6 12 4.6" stroke="' + ink + '" stroke-width=".8" fill="none" stroke-linecap="round"/></g>';
    var seam = '<path class="lb-seam" d="M5 0H-9.4" stroke="' + ink + '" stroke-width=".7"/>';
    return '<g class="lb">' + legs + wings + body + shellA + shellB + seam + head + "</g>";
  }

  var api = { C: C, millipede: millipede, bounds: bounds, ladybug: ladybug, bz: bz, bzd: bzd, arc: arc, SWEEP: SWEEP, SOLE: SOLE, TOES: TOES };
  root.AbdBrand = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
