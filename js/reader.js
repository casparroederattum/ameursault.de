// A person on a bench, reading a book, in 3D and drawn with zeros and ones in the spirit of the
// spinning ASCII donut. For every character cell we shoot one ray into a small scene of simple
// bodies, take the surface it hits first and ask how much light falls on it: bright spots become
// a light 1, dark spots a heavy 0, and so do the outlines. The person turns a page and comes to
// rest after a few seconds. Drag sideways to turn the bench, tap (or Enter/Space) to pause or to
// set it going again.
(function () {
  var button = document.getElementById("reader");
  if (!button) return;
  var canvas = button.querySelector("canvas");
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var COLS = 100, ROWS = 66;
  var CELL = 1.6;                 // a character cell is this much taller than wide
  var UNIT = COLS / 2.9;          // cells per unit of the 3D world: 2.9 units fit across
  var MID = { x: -0.02, y: 1.26 };    // the point of the world in the middle of the picture
  var TILT = 0.24;                // we look down on the bench a little
  var FPS = 30;

  // --- tiny 3D maths: a frame is a rotation (3x3, row by row) and a position ---
  function frame(r, p) { return { r: r, p: p }; }
  function apply(f, v) {
    var r = f.r, p = f.p;
    return [r[0] * v[0] + r[1] * v[1] + r[2] * v[2] + p[0],
            r[3] * v[0] + r[4] * v[1] + r[5] * v[2] + p[1],
            r[6] * v[0] + r[7] * v[1] + r[8] * v[2] + p[2]];
  }
  function move(f, x, y, z) { return frame(f.r, apply(f, [x, y, z])); }
  function turn(f, m) {
    var a = f.r, o = [];
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) {
      o.push(a[i * 3] * m[j] + a[i * 3 + 1] * m[j + 3] + a[i * 3 + 2] * m[j + 6]);
    }
    return frame(o, f.p);
  }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
  function rotZ(a) { var c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function soft(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }

  // --- the scene, part by part; the person looks along +z ---
  var LOOP = 5.25;                // everything repeats after this time, so it rests where it began
  // How light or dark things are.
  var WOOD = 0.55, SKIN = 1.45, HAIR = 0.12, SWEATER = 0.95, TROUSERS = 0.45, SHOES = 0.15, PAPER = 1.7, COVER = 0.22;
  function build(t, spin) {
    var parts = [], group = 0;    // parts of one group flow into each other, without an outline between
    var scene = turn(frame([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]), rotY(spin));
    function box(f, x, y, z, hx, hy, hz, tone) { parts.push({ f: move(f, x, y, z), h: [hx, hy, hz], tone: tone, group: group }); }
    function ball(f, x, y, z, rx, ry, rz, tone) { parts.push({ f: move(f, x, y, z), ball: [rx, ry, rz], tone: tone, group: group }); }
    // A rounded bar from point a to point b of the scene.
    function limb(a, b, radius, tone) {
      var u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(u[0], u[1], u[2]);
      u = [u[0] / len, u[1] / len, u[2] / len];
      var v = Math.abs(u[0]) > 0.9 ? [-u[1], u[0], 0] : [0, u[2], -u[1]], l = Math.hypot(v[0], v[1], v[2]);
      v = [v[0] / l, v[1] / l, v[2] / l]; // any direction square to u will do
      var w = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]];
      var g = turn(frame(scene.r, apply(scene, mix(a, b, 0.5))), [v[0], u[0], w[0], v[1], u[1], w[1], v[2], u[2], w[2]]);
      parts.push({ f: g, radius: radius, half: len / 2, tone: tone, group: group });
      ball(scene, a[0], a[1], a[2], radius, radius, radius, tone);
      ball(scene, b[0], b[1], b[2], radius, radius, radius, tone);
    }
    // From a frame back into scene points, undoing the turn of the whole scene.
    function local(f, x, y, z) {
      var p = apply(f, [x, y, z]), r = scene.r;
      return [r[0] * p[0] + r[3] * p[1] + r[6] * p[2], r[1] * p[0] + r[4] * p[1] + r[7] * p[2], r[2] * p[0] + r[5] * p[1] + r[8] * p[2]];
    }
    var phase = (t % LOOP) / LOOP, wave = 2 * Math.PI * phase;
    var breath = 0.01 * Math.sin(wave * 2);
    var page = soft((phase - 0.2) / 0.3);                 // 0: page lies right, 1: page lies left
    var reach = soft((phase - 0.08) / 0.12) * (1 - soft((phase - 0.36) / 0.14)); // hand at the page

    // bench
    [-0.36, -0.1, 0.16].forEach(function (z) { box(scene, 0, 0.82, z, 1.0, 0.035, 0.115, WOOD); });
    group = 1;
    box(scene, 0, 1.26, -0.52, 1.0, 0.085, 0.03, WOOD);
    group = 2;
    box(scene, 0, 1.54, -0.56, 1.0, 0.085, 0.03, WOOD);
    [-0.86, 0.86].forEach(function (x, i) {
      group = 3 + i * 2; box(scene, x, 0.4, 0.2, 0.032, 0.4, 0.032, SHOES);
      group = 4 + i * 2; box(scene, x, 0.82, -0.6, 0.032, 0.82, 0.032, SHOES);
    });

    // body
    group = 10;
    var torso = turn(move(scene, 0, 0.98, -0.16), rotX(-0.14));
    ball(scene, 0, 1.0, -0.14, 0.3, 0.18, 0.24, TROUSERS);
    ball(torso, 0, 0.36, 0, 0.29, 0.45, 0.21, SWEATER);
    ball(torso, 0, 0.62 + breath, 0.01, 0.34, 0.33, 0.22, SWEATER);
    var left = local(torso, -0.3, 0.8 + breath, 0), right = local(torso, 0.3, 0.8 + breath, 0);
    limb(left, right, 0.13, SWEATER);
    // head
    group = 11;
    limb(local(torso, 0, 0.88 + breath, 0), local(torso, 0, 1.08 + breath, 0.05), 0.085, SKIN);
    var head = turn(turn(move(torso, 0, 1.06 + breath, 0.05), rotX(0.42 + 0.02 * Math.sin(wave))), rotY(0.1 * Math.sin(wave * 3)));
    ball(head, 0, 0.2, 0.04, 0.185, 0.25, 0.205, SKIN);
    ball(head, 0, 0.09, 0.1, 0.11, 0.11, 0.11, SKIN);     // chin
    ball(head, 0, 0.165, 0.26, 0.034, 0.055, 0.06, SKIN); // nose
    ball(head, 0, 0.33, -0.05, 0.225, 0.2, 0.235, HAIR);
    ball(head, 0.03, 0.42, 0.09, 0.17, 0.085, 0.15, HAIR);   // fringe
    ball(head, 0, 0.19, -0.1, 0.19, 0.18, 0.15, HAIR);   // back of the head
    [-1, 1].forEach(function (side) {
      ball(head, side * 0.195, 0.17, 0.03, 0.035, 0.06, 0.045, SKIN); // ear
      ball(head, side * 0.085, 0.235, 0.22, 0.036, 0.034, 0.04, 0); // eye
    });

    // book
    group = 12;
    var book = turn(move(scene, 0, 1.47, 0.56), rotX(0.55)), OPEN = 0.42;
    [1, -1].forEach(function (side) {
      var half = turn(book, rotY(side * OPEN));
      box(half, side * 0.21, 0, 0, 0.21, 0.29, 0.02, COVER);
      box(half, side * 0.2, 0.02, -0.055, 0.19, 0.285, 0.035, PAPER);
    });
    var leaf = turn(book, rotY(OPEN + 0.15 + page * (Math.PI - 2 * OPEN - 0.3)));
    if (page > 0 && page < 1) box(leaf, 0.2, 0.02, 0, 0.19, 0.285, 0.012, PAPER);

    // arms
    [1, -1].forEach(function (side) {
      group = 13 + side;
      var shoulder = side > 0 ? right : left;
      var elbow = [side * 0.47, 1.3, 0.02];
      var hand = local(turn(book, rotY(side * OPEN)), side * 0.41, -0.16, 0.02);
      if (side > 0) hand = mix(hand, local(leaf, 0.38, 0.1, 0), reach);
      var wrist = mix(elbow, hand, 0.8);
      limb(shoulder, elbow, 0.115, SWEATER);
      limb(elbow, wrist, 0.09, SWEATER);
      limb(wrist, hand, 0.06, SKIN);
    });

    // legs: the left one stands, the right one is crossed over it and swings a little
    var swing = 0.06 * Math.sin(wave * 2);
    [{ hip: [-0.15, 1.0, -0.06], knee: [-0.18, 1.0, 0.64], foot: [-0.18, 0.16, 0.56], toe: 0 },
     { hip: [0.15, 1.02, -0.06], knee: [0.0, 1.17, 0.64], foot: [-0.3, 0.52 + swing * 0.5, 0.9 + swing], toe: -0.3 }].forEach(function (leg, i) {
      group = 15 + i;
      limb(leg.hip, leg.knee, 0.135, TROUSERS);
      limb(leg.knee, mix(leg.knee, leg.foot, 0.5), 0.112, TROUSERS);
      limb(mix(leg.knee, leg.foot, 0.4), leg.foot, 0.09, TROUSERS);
      group += 10;
      var shoe = turn(move(scene, leg.foot[0], leg.foot[1] - 0.09, leg.foot[2]), rotX(leg.toe));
      ball(shoe, 0, 0, 0.1, 0.09, 0.075, 0.21, SHOES);
      box(shoe, 0, -0.05, 0.1, 0.07, 0.025, 0.19, SHOES);
    });
    return parts;
  }

  // --- which part does the ray (from the eye, straight ahead) hit first? ---
  // Everything is first turned into the eye's view, so every ray simply runs along -z.
  var view = turn(frame([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]), rotX(TILT));
  function toView(part) {
    var r = turn(view, part.f.r).r, p = apply(view, [part.f.p[0] - MID.x, part.f.p[1] - MID.y, part.f.p[2]]);
    part.r = r; part.p = p;
    // Ray direction (0, 0, -1) in the part's own axes.
    part.d = [-r[6], -r[7], -r[8]];
    var reach = part.ball ? Math.max(part.ball[0], part.ball[1], part.ball[2]) :
      part.h ? Math.hypot(part.h[0], part.h[1], part.h[2]) : Math.hypot(part.radius, part.half);
    part.reach2 = reach * reach;
  }
  var hit = { t: 0, n: [0, 0, 0] };
  function boxHit(o, d, h) {
    var near = -Infinity, far = Infinity, axis = 0;
    for (var i = 0; i < 3; i++) {
      if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o[i]) > h[i]) return false; continue; }
      var a = (-h[i] - o[i]) / d[i], b = (h[i] - o[i]) / d[i];
      if (a > b) { var c = a; a = b; b = c; }
      if (a > near) { near = a; axis = i; }
      if (b < far) far = b;
      if (near > far) return false;
    }
    hit.t = near; hit.n = [0, 0, 0]; hit.n[axis] = d[axis] > 0 ? -1 : 1;
    return true;
  }
  function ballHit(o, d, r) {
    var ox = o[0] / r[0], oy = o[1] / r[1], oz = o[2] / r[2], dx = d[0] / r[0], dy = d[1] / r[1], dz = d[2] / r[2];
    var a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz, q = b * b - a * (ox * ox + oy * oy + oz * oz - 1);
    if (q < 0) return false;
    var t = (-b - Math.sqrt(q)) / a, n = [(ox + t * dx) / r[0], (oy + t * dy) / r[1], (oz + t * dz) / r[2]];
    var l = Math.hypot(n[0], n[1], n[2]);
    hit.t = t; hit.n = [n[0] / l, n[1] / l, n[2] / l];
    return true;
  }
  function cylHit(o, d, radius, half) { // axis along y
    var a = d[0] * d[0] + d[2] * d[2], best = Infinity, n = null, t, y;
    if (a > 1e-9) {
      var b = o[0] * d[0] + o[2] * d[2], c = o[0] * o[0] + o[2] * o[2] - radius * radius;
      var q = b * b - a * c;
      if (q < 0) return false;
      t = (-b - Math.sqrt(q)) / a; y = o[1] + t * d[1];
      if (Math.abs(y) <= half) { best = t; n = [(o[0] + t * d[0]) / radius, 0, (o[2] + t * d[2]) / radius]; }
    }
    if (Math.abs(d[1]) > 1e-9) {
      var side = d[1] > 0 ? -1 : 1;
      t = (side * half - o[1]) / d[1];
      var x = o[0] + t * d[0], z = o[2] + t * d[2];
      if (t < best && x * x + z * z <= radius * radius) { best = t; n = [0, side, 0]; }
    }
    if (!n) return false;
    hit.t = best; hit.n = n;
    return true;
  }

  // --- light ---
  var LIGHT = [-0.5, 0.7, 0.51];
  function brightness(part, n) {
    var r = part.r;
    var l = (r[0] * n[0] + r[1] * n[1] + r[2] * n[2]) * LIGHT[0] +
            (r[3] * n[0] + r[4] * n[1] + r[5] * n[2]) * LIGHT[1] +
            (r[6] * n[0] + r[7] * n[1] + r[8] * n[2]) * LIGHT[2];
    return Math.max(0, Math.min(1, (0.5 + 0.5 * l) * (part.tone === undefined ? 1 : part.tone)));
  }

  // --- drawing: each digit in each shade of gray is painted once and then only copied ---
  var SHADES = ["#0e0e10", "#1b1c1e", "#2f3134", "#4b4d51", "#6b6e72", "#8e9196"];
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // mixes 0s and 1s evenly
  var atlas = document.createElement("canvas"), cw = 0, ch = 0, width = 0;
  function resize() {
    var w = button.clientWidth, dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (!w) return;
    width = w;
    cw = Math.max(1, Math.round(w * dpr / COLS)); ch = Math.round(cw * CELL);
    canvas.width = cw * COLS; canvas.height = ch * ROWS;
    atlas.width = cw * 2; atlas.height = ch * SHADES.length;
    var a = atlas.getContext("2d");
    a.font = "500 " + Math.round(ch * 0.98) + "px 'JetBrains Mono', ui-monospace, Menlo, monospace";
    a.textAlign = "center"; a.textBaseline = "middle";
    SHADES.forEach(function (color, i) {
      a.fillStyle = color;
      a.fillText("0", cw * 0.5, ch * (i + 0.54), cw * 1.1);
      a.fillText("1", cw * 1.5, ch * (i + 0.54), cw * 1.1);
    });
  }

  var seenPart = new Int8Array(COLS * ROWS), depth = new Float64Array(COLS * ROWS), light = new Float64Array(COLS * ROWS);
  function draw(t, spin) {
    if (!cw) return;
    var parts = build(t, spin);
    parts.forEach(toView);
    // First look: which part does every cell see, how far away and how bright?
    for (var row = 0, i = 0; row < ROWS; row++) {
      var y = (ROWS / 2 - row - 0.5) * CELL / UNIT;
      for (var col = 0; col < COLS; col++, i++) {
        var x = (col + 0.5 - COLS / 2) / UNIT, first = Infinity;
        seenPart[i] = -1;
        for (var k = 0; k < parts.length; k++) {
          var part = parts[k], r = part.r, dx = x - part.p[0], dy = y - part.p[1], dz = 10 - part.p[2];
          if (dx * dx + dy * dy > part.reach2) continue; // the ray passes this part by
          var o = [r[0] * dx + r[3] * dy + r[6] * dz,
                   r[1] * dx + r[4] * dy + r[7] * dz,
                   r[2] * dx + r[5] * dy + r[8] * dz];
          var ok = part.ball ? ballHit(o, part.d, part.ball) : part.h ? boxHit(o, part.d, part.h) : cylHit(o, part.d, part.radius, part.half);
          if (ok && hit.t < first) { first = hit.t; seenPart[i] = part.group; light[i] = brightness(part, hit.n); }
        }
        depth[i] = first;
      }
    }
    // Then draw. A cell on the rim of a part (its neighbour sees something clearly behind it) is
    // outline; a cell right behind such a rim stays empty, so that overlapping parts stand apart.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (row = 0, i = 0; row < ROWS; row++) {
      for (col = 0; col < COLS; col++, i++) {
        if (seenPart[i] < 0) continue;
        var near = depth[i] + 0.1, rim = false, gap = false;
        if (col === 0 || col === COLS - 1 || row === 0 || row === ROWS - 1) rim = true;
        else [i - 1, i + 1, i - COLS, i + COLS].forEach(function (j) {
          if (seenPart[j] === seenPart[i]) return;
          if (depth[j] > near) rim = true;
          if (seenPart[j] > 9 && depth[j] < depth[i] - 0.1) gap = true; // not behind the bench
        });
        if (gap) continue;
        var one = !rim && light[i] * 16 > BAYER[(row % 4) * 4 + col % 4] + 0.5 ? 1 : 0;
        var shade = rim ? 0 : 1 + Math.min(SHADES.length - 2, Math.floor(light[i] * (SHADES.length - 1)));
        ctx.drawImage(atlas, one * cw, shade * ch, cw, ch, col * cw, row * ch, cw, ch);
      }
    }
  }

  // --- time: only runs while the person is on screen and not paused ---
  var MOVES = 4, SLOWS = 2.5;     // seconds at full speed, then seconds to come to rest
  var ran = 0;                    // how long it has been moving
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var t = 0, turned = 0, last = 0, raf = 0, seen = true, paused = calm, drag = null;
  // It sways from side to side; dragging adds a turn on top.
  function paint() { draw(t, -0.84 + 0.12 * Math.sin(t / LOOP * 2 * Math.PI) + turned); }
  function tick(now) {
    raf = requestAnimationFrame(tick);
    if (last && now - last < 1000 / FPS - 2) return;
    var dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    ran += dt;
    var x = Math.min(Math.max((ran - MOVES) / SLOWS, 0), 1);
    t += dt * (1 - x * x * (3 - 2 * x)); // full speed, then a soft slow-down
    paint();
    if (x === 1) { paused = true; update(); }
  }
  function update() {
    var run = seen && !paused;
    if (run && !raf) { last = 0; raf = requestAnimationFrame(tick); }
    if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    button.setAttribute("aria-pressed", paused ? "true" : "false");
  }

  button.addEventListener("pointerdown", function (ev) {
    if (ev.button > 0) return;
    drag = { id: ev.pointerId, x: ev.clientX, turned: turned, moved: false };
    try { button.setPointerCapture(ev.pointerId); } catch (err) { /* old browsers */ }
  });
  button.addEventListener("pointermove", function (ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    var d = ev.clientX - drag.x;
    if (Math.abs(d) > 4) drag.moved = true;
    if (drag.moved) { turned = drag.turned + d * 0.012; if (!raf) paint(); }
  });
  var swallow = false; // a drag ends with a click too; that one must not pause
  function release(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    swallow = drag.moved;
    drag = null;
  }
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", function (ev) { release(ev); swallow = false; });
  button.addEventListener("click", function (ev) {
    if (swallow && ev.detail) { swallow = false; return; }
    paused = !paused;
    if (!paused) ran = 0;
    update();
  });

  resize();
  paint();
  // The digits' own font may arrive a moment later. Asked again once everything has loaded:
  // on a first visit the browser may not know the font yet when this script starts.
  function digitFont() {
    if (!document.fonts || !document.fonts.load) return;
    document.fonts.load("500 12px 'JetBrains Mono'").then(function () { resize(); paint(); }, function () {});
  }
  digitFont();
  window.addEventListener("load", digitFont);
  window.addEventListener("resize", function () {
    if (button.clientWidth !== width) { resize(); paint(); }
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      seen = entries[entries.length - 1].isIntersecting;
      update();
    }).observe(button);
  }
  update();
})();
