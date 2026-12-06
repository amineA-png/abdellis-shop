/* ABDELLI'S motion: the ladybug that flies to the logo, the millipede hero, the colour flip showcase, the
   line-drawn delivery scene, the three-generation story and the FAQ. Exposed as window.AbdMotion and driven by
   app.js. Everything checks prefers-reduced-motion and degrades to a still picture. Plain ES5. */
(function (w) {
  "use strict";
  var B = w.AbdBrand, d = document;
  var reduce = !!(w.matchMedia && w.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function $(s, r) { return (r || d).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || d).querySelectorAll(s)); }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function rtl() { return d.documentElement.dir === "rtl"; }
  /** Calls fn(el) once el is on screen (or right away without IntersectionObserver). */
  function onView(el, fn, opts) {
    if (!el) return;
    if (!("IntersectionObserver" in w)) return fn(el);
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); fn(el); } });
    }, opts || { threshold: 0.25 });
    io.observe(el);
  }
  /** Toggles .is-live while el is visible so looping CSS animations pause off screen. */
  function liveWhileVisible(el) {
    if (!el || !("IntersectionObserver" in w)) { if (el) el.classList.add("is-live"); return; }
    new IntersectionObserver(function (es) { es.forEach(function (e) { el.classList.toggle("is-live", e.isIntersecting); }); }, { threshold: 0.05 }).observe(el);
  }

  /* ------------------------------------------------------------------ */
  /* Ladybug: the apostrophe of ABDELLI'S. It can fly between any two points on screen and land on the logo. */
  var BUG_SVG = function (fly) { return '<svg viewBox="-14 -14 28 28" aria-hidden="true" focusable="false">' + B.ladybug({ legs: fly, wings: fly }) + "</svg>"; };
  var bug = { rest: null, flyer: null, busy: false, last: 0 };

  function restBox() {
    var el = bug.rest; if (!el) return null;
    var r = el.getBoundingClientRect();
    if (!r.width) return null;
    var rot = parseFloat(getComputedStyle(el.parentNode).getPropertyValue("--lb-r")) || 106;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, size: r.width, rot: rot };
  }
  /** Smooth path through points (Catmull-Rom). Returns a sampler p(t) -> {x, y, a}. */
  function spline(pts) {
    var segs = [];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      segs.push([p1, [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6], p2]);
    }
    var lens = segs.map(function (s) { return B.arc(s).len; }), tot = lens.reduce(function (a, b) { return a + b; }, 0);
    var arcs = segs.map(function (s) { return B.arc(s); });
    return { len: tot, at: function (t) {
      var dist = clamp(t, 0, 1) * tot, k = 0;
      while (k < segs.length - 1 && dist > lens[k]) { dist -= lens[k]; k++; }
      var u = arcs[k].at(clamp(dist, 0, lens[k])), p = B.bz(segs[k], u), dv = B.bzd(segs[k], u);
      return { x: p[0], y: p[1], a: Math.atan2(dv[1], dv[0]) * 180 / Math.PI };
    } };
  }
  function angleLerp(a, b, t) { var dd = ((b - a + 540) % 360) - 180; return a + dd * t; }
  /**
   * Flies the ladybug from `from` to `to` ({x,y,size,rot} in viewport px) through `via` points.
   * The flyer grows while airborne (it is closer to us) and shrinks back to `to.size` to land.
   */
  function fly(from, to, via, ms, done) {
    if (!bug.flyer) {
      bug.flyer = d.createElement("div");
      bug.flyer.className = "lb-flyer";
      bug.flyer.setAttribute("aria-hidden", "true");
      bug.flyer.innerHTML = BUG_SVG(true);
      d.body.appendChild(bug.flyer);
    }
    var f = bug.flyer, pts = [[from.x, from.y]].concat(via || []).concat([[to.x, to.y]]), path = spline(pts);
    var big = Math.max(to.size, from.size) * 2.4, t0 = null;
    f.style.width = from.size + "px"; f.style.height = from.size + "px";
    f.classList.add("is-flying"); f.hidden = false;
    bug.busy = true;
    function frame(ts) {
      if (t0 === null) t0 = ts;
      var raw = clamp((ts - t0) / ms, 0, 1), t = ease(raw), p = path.at(t);
      // Size: from -> big -> to; heading follows the path, then turns to the landing pose
      var sz = raw < 0.2 ? from.size + (big - from.size) * easeOut(raw / 0.2) : raw > 0.78 ? big + (to.size - big) * ease((raw - 0.78) / 0.22) : big;
      var a = p.a;
      if (raw < 0.12) a = angleLerp(from.rot, p.a, raw / 0.12);
      if (raw > 0.86) a = angleLerp(p.a, to.rot, (raw - 0.86) / 0.14);
      if (raw > 0.9) f.classList.remove("is-flying");
      f.style.transform = "translate3d(" + (p.x - sz / 2).toFixed(1) + "px," + (p.y - sz / 2).toFixed(1) + "px,0) rotate(" + a.toFixed(1) + "deg)";
      f.style.width = sz.toFixed(1) + "px"; f.style.height = sz.toFixed(1) + "px";
      if (raw < 1) requestAnimationFrame(frame);
      else { bug.busy = false; bug.last = Date.now(); if (done) done(); }
    }
    requestAnimationFrame(frame);
  }
  function hideFlyer() { if (bug.flyer) { bug.flyer.hidden = true; bug.flyer.classList.remove("is-flying"); } }
  function land() { if (bug.rest) bug.rest.parentNode.classList.remove("lb-away"); hideFlyer(); var r = bug.rest; if (r) { r.classList.remove("settle"); void r.offsetWidth; r.classList.add("settle"); } }

  /** A playful loop around a point, as waypoints. */
  function loopAround(cx, cy, rad, dir) {
    var pts = [], s = dir || 1;
    for (var k = 0; k <= 5; k++) { var a = (-90 + s * k * 72) * Math.PI / 180; pts.push([cx + Math.cos(a) * rad * 1.25, cy + Math.sin(a) * rad]); }
    return pts;
  }

  var ladybug = {
    /** Wires the ladybug sitting in the header logo. intro: fly in from `fromEl` (or from off screen). */
    init: function (restEl, opts) {
      opts = opts || {};
      bug.rest = restEl;
      if (!restEl) return;
      var logo = restEl.closest(".logo");
      if (reduce) return;
      // Hover the logo: the ladybug takes a short loop and lands again (like the finger video)
      if (logo && !logo.getAttribute("data-lb")) {
        logo.setAttribute("data-lb", "1");
        logo.addEventListener("mouseenter", function () { if (Date.now() - bug.last > 1200) ladybug.hop(); });
      }
      if (opts.intro) setTimeout(function () { ladybug.intro(opts.fromEl); }, opts.delay || 0);
    },
    /** Short take-off and landing on the logo. */
    hop: function () {
      var r = restBox(); if (!r || bug.busy) return;
      var s = rtl() ? -1 : 1;
      bug.rest.parentNode.classList.add("lb-away");
      fly(r, r, [[r.x + s * 40, r.y + 34], [r.x + s * 86, r.y + 64], [r.x + s * 40, r.y + 96], [r.x - s * 26, r.y + 60]], 1700, land);
    },
    /** Fly from an element (e.g. the hero millipede's head) or from off screen to the logo. */
    intro: function (fromEl) {
      var r = restBox(); if (!r || bug.busy) return;
      var vw = w.innerWidth, vh = w.innerHeight, s = rtl() ? -1 : 1, from;
      if (fromEl && fromEl.getBoundingClientRect) {
        var b = fromEl.getBoundingClientRect();
        from = { x: b.left + b.width / 2, y: b.top + b.height / 2, size: Math.max(10, b.width), rot: -90 };
        if (fromEl.classList) fromEl.classList.add("lb-gone");
      } else from = { x: s > 0 ? vw + 30 : -30, y: Math.min(vh * 0.55, 420), size: r.size, rot: s > 0 ? 180 : 0 };
      bug.rest.parentNode.classList.add("lb-away");
      var cx = clamp(from.x - s * 120, 80, vw - 80), cy = clamp(from.y - 90, 120, vh - 60);
      fly(from, r, loopAround(cx, cy, 46, -s).concat([[r.x + s * 60, r.y + 70], [r.x + s * 18, r.y + 22]]), 3200, land);
    },
    /** Fly from the logo to an element, sit there, then come back. Used when the hero millipede is tapped. */
    visit: function (el, stay) {
      var r = restBox(); if (!r || bug.busy || !el) return;
      var b = el.getBoundingClientRect(), to = { x: b.left + b.width / 2, y: b.top + b.height / 2, size: Math.max(12, b.width), rot: -80 };
      var s = rtl() ? -1 : 1;
      bug.rest.parentNode.classList.add("lb-away");
      fly(r, to, [[r.x + s * 50, r.y + 80], [(r.x + to.x) / 2, Math.min(r.y, to.y) + 40], [to.x - s * 60, to.y - 70]], 2000, function () {
        el.classList.remove("lb-gone"); el.classList.add("lb-here"); hideFlyer();
        setTimeout(function () {
          el.classList.remove("lb-here");
          var b2 = el.getBoundingClientRect(), from = { x: b2.left + b2.width / 2, y: b2.top + b2.height / 2, size: to.size, rot: -80 }, r2 = restBox();
          if (!r2) return land();
          fly(from, r2, loopAround(from.x + s * 30, from.y - 80, 40, s).concat([[r2.x + s * 40, r2.y + 50]]), 2600, land);
        }, stay || 1400);
      });
    }
  };

  /* ------------------------------------------------------------------ */
  /* Millipede hero: footprints stamp in one by one, the head pops, then it walks on the spot.
     Tap it and it runs; the ladybug comes down to visit. */
  function millipedeHero(el, opts) {
    if (!el) return null;
    opts = opts || {};
    var fresh = el.cloneNode(false); fresh.className = fresh.className.replace(/\bmp-(intro|walk|run|still)\b/g, "").trim();
    el.parentNode.replaceChild(fresh, el); el = fresh;
    var flip = rtl();
    var m = B.millipede({ cls: true, curve: [[6, 54], [34, 86], [92, 82], [132, 26]], n: 7, s0: 0.74, s1: 1.08, hr: 8.2 });
    var bb = B.bounds(m, 10);
    var h = m.head;
    // Where the ladybug sits on the hero: on top of the head, between the antennae
    var bx = h.x + h.r * 0.2, by = h.y - h.r * 2.1;
    el.innerHTML = '<svg class="mp" viewBox="' + bb.map(function (x) { return x.toFixed(1); }).join(" ") + '" aria-hidden="true" focusable="false"' + (flip ? ' style="transform:scaleX(-1)"' : "") + ">" + m.svg +
      '<g class="mp-bug" transform="translate(' + bx.toFixed(1) + " " + by.toFixed(1) + ') rotate(-70) scale(.42)">' + B.ladybug({ wings: false }) + "</g></svg>";
    var svg = el.firstChild;
    if (reduce) { el.classList.add("mp-still"); return svg; }
    el.classList.add("mp-intro");
    setTimeout(function () { el.classList.remove("mp-intro"); el.classList.add("mp-walk"); }, 2300);
    liveWhileVisible(el);
    // Tap / click: run, and the ladybug visits
    el.addEventListener("click", function () {
      el.classList.remove("mp-run"); void el.offsetWidth; el.classList.add("mp-run");
      setTimeout(function () { el.classList.remove("mp-run"); }, 1400);
      var spot = $(".mp-bug", el);
      if (spot && spot.classList.contains("lb-gone")) ladybug.visit(spot, 1600);
    });
    // Pointer: the millipede leans toward the cursor
    var host = opts.host || el.parentNode;
    host._mp = el;
    if (w.matchMedia && w.matchMedia("(hover: hover)").matches && !host._mpOn) {
      host._mpOn = true;
      host.addEventListener("pointermove", function (e) {
        var el = host._mp; if (!el) return;
        var r = el.getBoundingClientRect(), dx = (e.clientX - (r.left + r.width / 2)) / r.width, dy = (e.clientY - (r.top + r.height / 2)) / r.height;
        el.style.setProperty("--lean-x", clamp(dx * 14, -14, 14).toFixed(1) + "px");
        el.style.setProperty("--lean-y", clamp(dy * 10, -10, 10).toFixed(1) + "px");
        el.style.setProperty("--lean-r", clamp(dx * 4, -4, 4).toFixed(2) + "deg");
      });
      host.addEventListener("pointerleave", function () { var el = host._mp; if (!el) return; el.style.setProperty("--lean-x", "0px"); el.style.setProperty("--lean-y", "0px"); el.style.setProperty("--lean-r", "0deg"); });
    }
    return svg;
  }

  /* ------------------------------------------------------------------ */
  /* Footprint trail: footprints appear one after the other, like someone walking past, then fade. */
  function trail(el, n) {
    if (!el) return;
    n = n || 9;
    var h = "";
    for (var k = 0; k < n; k++) {
      var x = 10 + k * 58, y = k % 2 ? 44 : 20, s = 0.9 + k * 0.04;
      h += '<g class="tr-step" style="--k:' + k + '" transform="translate(' + x + " " + y + ") rotate(" + (k % 2 ? 8 : -6) + ") scale(" + s.toFixed(2) + " " + (k % 2 ? -s : s).toFixed(2) + ')"><path d="' + B.SOLE + '"/>' +
        B.TOES.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + q[2] + '"/>'; }).join("") + "</g>";
    }
    el.innerHTML = '<svg viewBox="-10 0 ' + (n * 58 + 20) + ' 66" aria-hidden="true" focusable="false"' + (rtl() ? ' style="transform:scaleX(-1)"' : "") + "><g fill=\"currentColor\">" + h + "</g></svg>";
    liveWhileVisible(el);
  }

  /* ------------------------------------------------------------------ */
  /* Delivery scene, line drawn (shop -> van -> house -> tick). state: "loop" | "new" | "shipped" | "delivered" | "off" */
  function deliveryScene(state, labels) {
    labels = labels || {};
    var ink = "currentColor";
    var tree = function (x, s) {
      return '<g class="dl-tree" transform="translate(' + x + ' 118) scale(' + (s || 1) + ')"><path class="dl-line" d="M0 0V-26" stroke="' + ink + '"/><circle class="dl-fill dl-green" cx="0" cy="-34" r="11"/><path class="dl-line" d="M0 -14L-6 -22M0 -20L6 -28" stroke="' + ink + '"/></g>';
    };
    var stripes = "";
    for (var i = 0; i < 6; i++) stripes += '<path class="dl-fill ' + (i % 2 ? "dl-white" : "dl-red") + '" d="M' + (32 + i * 13) + " 58h13v12a6.5 6.5 0 0 1-13 0z\"/>";
    var shop = '<g class="dl-shop">' +
      '<path class="dl-line" d="M36 118V70H106V118" stroke="' + ink + '"/>' + stripes +
      '<path class="dl-line" d="M30 58H110L104 48H36Z" stroke="' + ink + '"/>' +
      '<rect class="dl-line dl-glass" x="46" y="82" width="22" height="22" rx="2" stroke="' + ink + '"/>' +
      '<path class="dl-line" d="M78 118V84H96V118" stroke="' + ink + '"/>' +
      '<g class="dl-sign" transform="translate(70 40)"><path class="dl-fill dl-red" d="M-14 -4h28v8h-28z" opacity=".0"/></g></g>';
    var house = '<g class="dl-house">' +
      '<path class="dl-line dl-wall" d="M330 118V72L362 50L394 72V118" stroke="' + ink + '"/>' +
      '<path class="dl-fill dl-roof" d="M322 76L362 46L402 76L396 80L362 55L328 80Z"/>' +
      '<rect class="dl-line" x="340" y="82" width="14" height="14" rx="1.5" stroke="' + ink + '"/>' +
      '<path class="dl-line dl-door" d="M366 118V96a7 7 0 0 1 14 0V118" stroke="' + ink + '"/></g>';
    var van = '<g class="dl-van"><g class="dl-van-body">' +
      '<path class="dl-line dl-vanfill" d="M0 -30H42V0H0Z" stroke="' + ink + '"/>' +
      '<path class="dl-line dl-vanfill" d="M42 -20H56L64 -10V0H42Z" stroke="' + ink + '"/>' +
      '<path class="dl-line" d="M47 -17H55L59 -11H47Z" stroke="' + ink + '"/>' +
      '<g class="dl-box" transform="translate(14 -21)"><path class="dl-fill dl-yellow" d="M0 0h14v12H0z"/><path class="dl-line" d="M0 0h14v12H0zM7 0v4" stroke="' + ink + '"/></g></g>' +
      '<g class="dl-wheel" transform="translate(12 0)"><circle class="dl-line dl-wheelfill" r="6" stroke="' + ink + '"/><path class="dl-line dl-spoke" d="M-3 0h6" stroke="' + ink + '"/></g>' +
      '<g class="dl-wheel" transform="translate(52 0)"><circle class="dl-line dl-wheelfill" r="6" stroke="' + ink + '"/><path class="dl-line dl-spoke" d="M-3 0h6" stroke="' + ink + '"/></g></g>';
    var tick = '<g class="dl-tick" transform="translate(398 46)"><circle class="dl-fill dl-yellow" r="11"/><path d="M-5 0l3.4 3.6L5.4-4" stroke="' + ink + '" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>';
    var parcel = '<g class="dl-parcel" transform="translate(386 106)"><path class="dl-fill dl-yellow" d="M0 0h12v12H0z"/><path class="dl-line" d="M0 0h12v12H0zM6 0v4" stroke="' + ink + '"/></g>';
    var dots = '<path class="dl-route" d="M112 128H320" stroke="' + ink + '"/>';
    var clouds = '<g class="dl-clouds"><path class="dl-cloud" d="M150 30h40M164 22h36M250 36h44M262 28h30" stroke="' + ink + '"/></g>';
    var lab = labels.from || labels.to ? '<text class="dl-label" x="70" y="140" text-anchor="middle">' + (labels.from || "") + '</text><text class="dl-label" x="362" y="140" text-anchor="middle">' + (labels.to || "") + "</text>" : "";
    var out = '<svg class="dl dl-' + (state || "loop") + '" viewBox="0 20 430 128" role="img" aria-label="' + (labels.aria || "") + '"' + (rtl() ? ' style="transform:scaleX(-1)"' : "") + ">" +
      clouds + tree(18, 0.9) + tree(126, 0.8) + tree(306, 0.85) + tree(418, 0.75) +
      '<path class="dl-line dl-ground" d="M4 118H426" stroke="' + ink + '"/>' + dots + shop + house + parcel + '<g class="dl-van-pos">' + van + "</g>" + tick + lab + "</svg>";
    return out.replace(/ class="dl-line/g, ' pathLength="1" class="dl-line');
  }
  /** Mounts a delivery scene: draws itself in when visible, loops while visible. */
  function delivery(el, state, labels) {
    if (!el) return;
    el.innerHTML = deliveryScene(state, labels);
    if (reduce) { el.classList.add("dl-done"); return; }
    onView(el, function () { el.classList.add("dl-on"); }, { threshold: 0.3 });
    liveWhileVisible(el);
  }

  /* ------------------------------------------------------------------ */
  /* Split-panel flip showcase (like a product reveal): two panels, the narrow one shows the next look.
     Tap the narrow panel or the arrow: the panels trade places, the badge flips, and the next look slides in.
     looks: [{ title, kicker, img (html), tint (css colour), front, back (badge faces), dots: [{c, hex, label}], view: id }] */
  function flipShow(el, looks, txt) {
    if (!el || looks.length < 2) { if (el) el.hidden = true; return; }
    if (el._fsStop) el._fsStop();
    var fresh = el.cloneNode(false); el.parentNode.replaceChild(fresh, el); el = fresh;
    txt = txt || {};
    var i = 0, timer = null, busy = false, paused = false;
    function panel(L, cls) {
      return '<div class="fs-panel ' + cls + '" style="--tint:' + L.tint + '">' +
        '<div class="fs-art">' + L.img + "</div>" +
        '<div class="fs-txt"><small>' + L.kicker + "</small><b>" + L.title + "</b>" +
        (L.dots && L.dots.length ? '<span class="fs-dots">' + L.dots.map(function (q, k) { return '<button type="button" class="fs-dot" data-fs-tint="' + q.hex + '"' + (q.src ? ' data-fs-src="' + q.src + '"' : "") + ' style="background:' + q.hex + '" aria-label="' + q.label + '" aria-pressed="' + (k === 0) + '"></button>'; }).join("") + "</span>" : "") +
        (L.view ? '<button type="button" class="btn btn-dark btn-sm fs-view" data-view="' + L.view + '">' + (txt.view || "View") + "</button>" : "") +
        "</div>" +
        '<span class="fs-badge"><span class="fs-face fs-front">' + L.front + '</span><span class="fs-face fs-back">' + L.back + "</span></span>" +
        '<button type="button" class="fs-reveal" data-fs-next aria-label="' + (txt.next || "Next") + '"><span>' + (txt.reveal || "Reveal") + '</span><span class="arr" aria-hidden="true">→</span></button>' +
        "</div>";
    }
    function render() {
      var a = looks[i % looks.length], b = looks[(i + 1) % looks.length];
      el.innerHTML = '<div class="fs-stage">' + panel(a, "is-main") + panel(b, "is-side") + "</div>" +
        '<div class="fs-count" aria-live="polite">' + ((i % looks.length) + 1) + " / " + looks.length + "</div>";
    }
    function next() {
      if (busy) return;
      busy = true;
      var st = $(".fs-stage", el);
      st.classList.add("is-swapping");
      setTimeout(function () {
        i = (i + 1) % looks.length;
        render();
        var st2 = $(".fs-stage", el);
        st2.classList.add("is-arriving");
        requestAnimationFrame(function () { requestAnimationFrame(function () { st2.classList.remove("is-arriving"); }); });
        busy = false;
      }, reduce ? 0 : 720);
    }
    function auto() { clearInterval(timer); if (!reduce) timer = setInterval(function () { if (!paused && !d.hidden && el.classList.contains("is-live")) next(); }, 5200); }
    render();
    liveWhileVisible(el);
    el.addEventListener("click", function (e) {
      var nx = e.target.closest("[data-fs-next]"), side = e.target.closest(".fs-panel.is-side"), dot = e.target.closest("[data-fs-tint]");
      if (dot) {
        var p = dot.closest(".fs-panel");
        p.style.setProperty("--tint", dot.getAttribute("data-fs-tint"));
        $$(".fs-dot", p).forEach(function (b) { b.setAttribute("aria-pressed", b === dot ? "true" : "false"); });
        p.classList.remove("is-tinting"); void p.offsetWidth; p.classList.add("is-tinting");
        var src = dot.getAttribute("data-fs-src"), im = $(".fs-art img", p);
        if (src && im && im.getAttribute("src") !== src) {
          im.classList.add("is-out");
          setTimeout(function () { im.onload = function () { im.classList.remove("is-out"); }; im.src = src; setTimeout(function () { im.classList.remove("is-out"); }, 600); }, reduce ? 0 : 220);
        }
        auto(); return;
      }
      if (e.target.closest("[data-view]")) return; // app.js opens the quick view
      if (nx || side) { next(); auto(); }
    });
    el.addEventListener("mouseenter", function () { paused = true; });
    el.addEventListener("mouseleave", function () { paused = false; });
    var x0 = null;
    el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; paused = true; }, { passive: true });
    el.addEventListener("touchend", function (e) {
      paused = false;
      if (x0 === null || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - x0; x0 = null;
      if (Math.abs(dx) > 50) { next(); auto(); }
    }, { passive: true });
    auto();
    el._fsStop = function () { clearInterval(timer); };
  }

  /* ------------------------------------------------------------------ */
  /* Three generations: a road draws itself as you scroll; footprints of three sizes walk along it; each
     generation's line drawing appears when the road reaches it, then keeps a small loop going. */
  var GEN_ART = {
    grandpa: '<svg viewBox="0 0 120 90" aria-hidden="true" focusable="false"><g class="g-line">' +
      '<path d="M8 74H112M18 74V86M102 74V86M14 66H106V74H14Z"/>' +
      '<path d="M40 66C40 56 46 48 58 46C66 45 70 40 76 40C84 40 88 46 88 54V66"/>' +
      '<path d="M50 66V58M58 66V56"/></g>' +
      '<g class="g-hammer"><path class="g-line" d="M86 20L104 38"/><path class="g-fill g-red" d="M78 14l10-6 8 8-6 10z"/></g>' +
      '<g class="g-spark"><path class="g-line" d="M70 32l-4-4M76 28l0-6M64 38l-6-1"/></g></svg>',
    father: '<svg viewBox="0 0 120 90" aria-hidden="true" focusable="false"><g class="g-line">' +
      '<path d="M16 84V40H104V84M8 84H112"/><path d="M26 84V56H50V84"/><rect x="60" y="54" width="34" height="18" rx="2"/></g>' +
      '<g class="g-awning"><path class="g-fill g-red" d="M12 26H32V36A10 10 0 0 1 12 36Z"/><path class="g-fill g-white" d="M32 26H52V36A10 10 0 0 1 32 36Z"/><path class="g-fill g-red" d="M52 26H72V36A10 10 0 0 1 52 36Z"/><path class="g-fill g-white" d="M72 26H92V36A10 10 0 0 1 72 36Z"/><path class="g-fill g-red" d="M92 26H108V36A8 8 0 0 1 92 36Z"/><path class="g-line" d="M10 26H110L104 16H16Z"/></g>' +
      '<g class="g-sign"><rect class="g-fill g-green" x="64" y="58" width="26" height="10" rx="2"/></g></svg>',
    kids: '<svg viewBox="0 0 120 90" aria-hidden="true" focusable="false"><g class="g-line">' +
      '<rect x="38" y="6" width="44" height="80" rx="8"/><path d="M54 12H66"/><path d="M46 64H74"/></g>' +
      '<g class="g-screen"><path class="g-fill g-red" d="M47 44C47 38 51 34 57 33C61 32 63 29 66 29C70 29 72 32 72 36V44Z"/><path class="g-line" d="M47 44H72"/></g>' +
      '<g class="g-ping"><circle class="g-fill g-green" cx="84" cy="14" r="9"/><path d="M80 14l3 3 5-6" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      '<g class="g-bag"><path class="g-line" d="M90 56H110L108 80H92Z"/><path class="g-line" d="M95 56V52A5 5 0 0 1 105 52V56"/></g></svg>'
  };
  function story(el) {
    if (!el) return;
    var steps = $$(".step", el);
    el.classList.add("st-js");
    steps.forEach(function (s, k) {
      var art = s.querySelector(".gen-art");
      if (art && !art.innerHTML) art.innerHTML = (GEN_ART[["grandpa", "father", "kids"][k]] || "").replace(/<(path|rect|circle) /g, '<$1 pathLength="1" ');
    });
    var road = $(".road", el);
    if (road) {
      // Footprints along the road: big (grandfather), medium (father), small (grandchildren)
      var fp = "", n = 15;
      for (var k = 0; k < n; k++) {
        var x = 20 + k * (960 / (n - 1)), y = k % 2 ? 34 : 18, s = k < 5 ? 1.05 : k < 10 ? 0.86 : 0.66;
        fp += '<g class="rd-step" style="--k:' + k + '" transform="translate(' + x.toFixed(0) + " " + y + ") scale(" + s + " " + (k % 2 ? -s : s) + ')"><path d="' + B.SOLE + '"/>' + B.TOES.map(function (q) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="' + q[2] + '"/>'; }).join("") + "</g>";
      }
      road.innerHTML = '<svg viewBox="0 0 1000 52" preserveAspectRatio="none" aria-hidden="true" focusable="false"' + (rtl() ? ' style="transform:scaleX(-1)"' : "") + '><path class="rd-path" d="M0 26H1000" pathLength="1"/><g class="rd-steps">' + fp + "</g></svg>";
    }
    if (reduce || !("IntersectionObserver" in w)) { el.classList.add("st-done"); steps.forEach(function (s) { s.classList.add("is-on"); }); return; }
    // Scroll-linked progress: 0 when the section enters, 1 when its middle passes the screen middle
    if (el._st) return el._st();
    var ticking = false;
    function upd() {
      ticking = false;
      var r = el.getBoundingClientRect(), vh = w.innerHeight;
      var p = clamp((vh * 0.9 - r.top) / (r.height * 0.75 + vh * 0.25), 0, 1);
      el.style.setProperty("--road", p.toFixed(3));
      var nOn = Math.round(p * 15);
      $$(".rd-step", el).forEach(function (g, k) { g.classList.toggle("on", k < nOn); });
      steps.forEach(function (s, k) { if (p > 0.08 + k * 0.3) s.classList.add("is-on"); });
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(upd); } }
    w.addEventListener("scroll", onScroll, { passive: true });
    w.addEventListener("resize", onScroll);
    el._st = upd;
    upd();
    liveWhileVisible(el);
  }

  /* ------------------------------------------------------------------ */
  /* FAQ: smooth open / close, the icon turns, and answers with an illustration draw it in. */
  function faq(root) {
    if (!root) return;
    $$("details", root).forEach(function (det) {
      if (det.getAttribute("data-anim")) return;
      det.setAttribute("data-anim", "1");
      var sum = det.querySelector("summary"), body = det.querySelector(".faq-body");
      if (!sum || !body) return;
      sum.addEventListener("click", function (e) {
        if (reduce || !body.animate) return;
        e.preventDefault();
        if (det.open) {
          var h = body.offsetHeight;
          det.classList.add("is-closing");
          var a = body.animate([{ height: h + "px", opacity: 1 }, { height: "0px", opacity: 0 }], { duration: 260, easing: "ease-in" });
          a.onfinish = function () { det.open = false; det.classList.remove("is-closing"); };
        } else {
          det.open = true;
          var h2 = body.offsetHeight;
          body.animate([{ height: "0px", opacity: 0 }, { height: h2 + "px", opacity: 1 }], { duration: 340, easing: "cubic-bezier(.2,.8,.2,1)" });
          var sc = det.querySelector(".dl-host") || (det.getAttribute("data-scene") && $(det.getAttribute("data-scene")));
          if (sc) { sc.classList.remove("dl-on"); void sc.offsetWidth; sc.classList.add("dl-on"); }
        }
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Count-up for numbers marked data-to (used by the wholesale page) */
  function countUp(el) {
    var end = +el.getAttribute("data-to"), t0 = null;
    if (reduce) { el.textContent = end; return; }
    function tick(ts) { if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / 1000); el.textContent = Math.round(end * easeOut(p)); if (p < 1) requestAnimationFrame(tick); }
    requestAnimationFrame(tick);
  }

  w.AbdMotion = { reduce: reduce, ladybug: ladybug, millipedeHero: millipedeHero, trail: trail, delivery: delivery, deliveryScene: deliveryScene, flipShow: flipShow, story: story, faq: faq, onView: onView, countUp: countUp, BUG_SVG: BUG_SVG, liveWhileVisible: liveWhileVisible };
})(window);
