// A 3D robot arm next to a Jenga tower, drawn with zeros and ones, in the spirit of the spinning
// ASCII donut. For every character cell we shoot one ray into a small scene of boxes and
// cylinders, take the surface it hits first and ask how much light falls on it: bright spots
// become a light 1, dark spots a heavy 0, and so do the outlines. The arm pulls a block out of the
// tower a little, pushes it back and comes to rest after a few seconds. Drag sideways to turn
// the scene, tap (or Enter/Space) to pause it or to set it going again.
(function () {
  var button = document.getElementById("arm");
  if (!button) return;
  var canvas = button.querySelector("canvas");
  var ctx = canvas.getContext("2d");
  if (!ctx) return;

  var COLS = 104, ROWS = 56;
  var CELL = 1.6;                 // a character cell is this much taller than wide
  var UNIT = COLS / 4.05;         // cells per unit of the 3D world: 4.05 units fit across
  var MID = { x: 0, y: 1.18 };    // the point of the world in the middle of the picture
  var TILT = 0.3;                 // we look down on the scene a little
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
  var LYING = rotX(Math.PI / 2);  // turns an upright cylinder so it lies along z, like a joint

  function soft(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }

  // --- the tower: layers of three blocks, every layer lies across the one below ---
  var TOWER = 1.28, LONG = 0.44, WIDE = 0.142, TALL = 0.135, LAYERS = 8;
  var STEP = 0.28;                // from one layer to the next
  var PULLED = 4;                 // the arm works on the middle block of this layer
  var OUT = 0.3;                  // how far that block sticks out from the start
  var GONE = { "2,2": 1, "6,0": 1, "7,1": 1 }; // blocks that somebody has already taken (layer, place)
  function tower(box, scene, pull) {
    for (var layer = 0; layer < LAYERS; layer++) for (var i = 0; i < 3; i++) {
      if (GONE[layer + "," + i]) continue;
      var side = (i - 1) * 0.297, along = layer % 2 === 0, y = TALL + layer * STEP;
      var slip = 0.02 * Math.sin(layer * 7.3 + i * 4.1); // nobody stacks them perfectly
      if (layer === PULLED && i === 1) slip = -OUT - pull;
      var tone = 0.75 + 0.15 * ((layer * 2 + i) % 3);
      if (along) box(scene, TOWER + slip, y, side, LONG, TALL, WIDE, tone);
      else box(scene, TOWER + side, y, slip, WIDE, TALL, LONG, tone);
    }
  }

  // --- the arm, part by part ---
  var SERVO = 0.01, WHITE = 1.3;  // the servos are black, the printed parts white
  var LOOP = 5.25;                // everything repeats after this time, so it rests where it began
  var BASE = -1.42, UPPER = 1.3, FORE = 1.1;
  function build(t, spin) {
    var parts = [];
    function box(f, x, y, z, hx, hy, hz, tone) { parts.push({ f: move(f, x, y, z), h: [hx, hy, hz], tone: tone || WHITE, block: f === scene }); }
    function cyl(f, x, y, z, radius, half, lying, tone) {
      var g = move(f, x, y, z);
      parts.push({ f: lying ? turn(g, LYING) : g, radius: radius, half: half, tone: tone || WHITE });
    }
    var phase = (t % LOOP) / LOOP;
    var near = soft(phase / 0.2) - soft((phase - 0.8) / 0.2);            // hand at the block
    var shut = soft((phase - 0.18) / 0.1) - soft((phase - 0.74) / 0.1);  // fingers closed
    var pull = 0.34 * (soft((phase - 0.3) / 0.18) - soft((phase - 0.54) / 0.18));

    // Where the wrist has to be, and the two angles that bring it there.
    var dx = TOWER - LONG - OUT - pull + 0.2 - 0.9 - 0.2 * (1 - near) - BASE;
    var dy = TALL + PULLED * STEP - 0.87 + 0.16 * (1 - near);
    var d = Math.hypot(dx, dy);
    var shoulder = -Math.atan2(dx, dy) + Math.acos((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d));
    var ex = dx + UPPER * Math.sin(shoulder), ey = dy - UPPER * Math.cos(shoulder); // from the elbow to the wrist
    var elbow = -Math.atan2(ex, ey) - shoulder;
    var wrist = -Math.PI / 2 - shoulder - elbow + 0.25 * (1 - near);     // the hand points at the tower

    var scene = turn(frame([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]), rotY(spin));
    tower(box, scene, pull);

    // My SO-101: white printed parts, black servos in the joints.
    var base = move(scene, BASE, 0, 0);
    box(base, -0.06, 0.07, 0, 0.44, 0.07, 0.36);                // foot
    box(base, -0.29, 0.36, 0, 0.17, 0.22, 0.24);                // housing at the back
    box(base, 0, 0.36, 0, 0.13, 0.15, 0.26, SERVO);
    box(base, 0.2, 0.42, 0, 0.07, 0.28, 0.22);                  // the column that turns
    box(base, 0.05, 0.66, 0, 0.21, 0.08, 0.25);
    cyl(base, 0, 0.87, 0, 0.19, 0.32, true, SERVO);

    var upper = turn(move(base, 0, 0.87, 0), rotZ(shoulder));
    box(upper, 0, 0.64, 0, 0.115, 0.48, 0.24);
    cyl(upper, 0, UPPER, 0, 0.18, 0.32, true, SERVO);

    var fore = turn(move(upper, 0, UPPER, 0), rotZ(elbow));
    box(fore, 0, 0.55, 0, 0.1, 0.39, 0.22);
    cyl(fore, 0, FORE, 0, 0.155, 0.3, true, SERVO);

    // The hand ends in a parallel gripper: a rail across, and two fingers that slide on it.
    var hand = turn(move(fore, 0, FORE, 0), rotZ(wrist)), slide = TALL + 0.01 + 0.14 * (1 - shut);
    box(hand, 0, 0.17, 0, 0.09, 0.08, 0.15);
    box(hand, 0, 0.33, 0, 0.17, 0.09, 0.18, SERVO);
    box(hand, 0, 0.47, 0, 0.52, 0.045, 0.18);                    // rail
    [-1, 1].forEach(function (s) {
      box(hand, s * 0.48, 0.56, 0, 0.04, 0.09, 0.18);          // its end plates
      box(hand, s * (slide + 0.07), 0.6, 0, 0.07, 0.09, 0.14);
      box(hand, s * (slide + 0.04), 0.79, 0, 0.04, 0.12, 0.08); // finger, thinner towards the tip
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
    var reach = part.h ? Math.hypot(part.h[0], part.h[1], part.h[2]) : Math.hypot(part.radius, part.half);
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
    return Math.max(0, Math.min(1, (0.5 + 0.5 * l) * (part.tone || 1)));
  }

  // --- drawing: each digit in each shade of gray is painted once and then only copied ---
  var SHADES = ["#0e0e10", "#1b1c1e", "#2c2e31", "#424448", "#5c5f63", "#7a7d82"];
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
          var ok = part.h ? boxHit(o, part.d, part.h) : cylHit(o, part.d, part.radius, part.half);
          if (ok && hit.t < first) { first = hit.t; seenPart[i] = k; light[i] = brightness(part, hit.n); }
        }
        depth[i] = first;
      }
    }
    // Then draw. A cell stays empty where two blocks of the tower touch and right
    // behind the rim of something nearer, so that blocks, arm and tower stand apart.
    // A cell on the rim of a part (its neighbour sees something clearly behind it) is outline.
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (row = 0, i = 0; row < ROWS; row++) {
      for (col = 0; col < COLS; col++, i++) {
        if (seenPart[i] < 0) continue;
        var near = depth[i] + 0.12, rim = false, gap = false, me = parts[seenPart[i]];
        if (col === 0 || col === COLS - 1 || row === 0 || row === ROWS - 1) rim = true;
        else [i - 1, i + 1, i - COLS, i + COLS].forEach(function (j) {
          if (seenPart[j] === seenPart[i]) return;
          var other = parts[seenPart[j]];
          if (depth[j] > near) rim = true;
          if (me.block && other && other.block && j > i) gap = true;
          if (other && !other.block !== !me.block && depth[j] < depth[i] - 0.12) gap = true;
        });
        if (gap) continue;
        if (me.tone === SERVO) rim = true;  // black all over
        var one = !rim && light[i] * 16 > BAYER[(row % 4) * 4 + col % 4] + 0.5 ? 1 : 0;
        var shade = rim ? 0 : 1 + Math.min(SHADES.length - 2, Math.floor(light[i] * (SHADES.length - 1)));
        ctx.drawImage(atlas, one * cw, shade * ch, cw, ch, col * cw, row * ch, cw, ch);
      }
    }
  }

  // --- time: only runs while the arm is on screen and not paused ---
  var MOVES = 4, SLOWS = 2.5;     // seconds at full speed, then seconds to come to rest
  var ran = 0;                    // how long it has been moving
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var t = 0, turned = 0, last = 0, raf = 0, seen = true, paused = calm, drag = null;
  // It swings from side to side; dragging adds a turn on top.
  function paint() { draw(t, -0.22 + 0.14 * Math.sin(t / LOOP * 2 * Math.PI) + turned); }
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
