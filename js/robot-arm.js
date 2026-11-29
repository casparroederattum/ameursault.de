// Robot arm and a Jenga tower: the arm picks up one block, puts it on top of the tower,
// the tower wobbles and falls over. Plays once, about 8 seconds. After that the arm is
// yours: drag the orange joints, tap the gripper.
// The arm follows a fixed timeline: we only say where the gripper (the "wrist") should be,
// and simple two-link inverse kinematics works out where the elbow goes. The falling blocks
// use a tiny physics step (gravity, floor, blocks landing on each other).
(function () {
  var svg = document.getElementById("arm-scene");
  if (!svg) return;
  var stage = svg.closest(".stage");
  var NS = "http://www.w3.org/2000/svg";

  var SHOULDER = { x: 90, y: 190 };
  var L1 = 140, L2 = 130;              // upper arm, forearm
  var OPEN = 34, SHUT = 27, CLOSED = 8; // half the gap between the fingers
  var HOLD = 30;                       // a held block's centre sits this far below the wrist
  var FLOOR = 270;                     // invisible floor: bottom edge of everything
  var RIGHT = 418;                     // invisible wall, so no block leaves the picture

  // The tower: 12 layers, 10 high. Layers alternate between one long block seen from the side
  // and three block ends. Each layer sits a little off the one below (0.35 each): small
  // inaccuracies that add up the higher it gets.
  var TX = 262, LAYERS = 12, LH = 10, BW = 48, EW = 15;
  function off(i) { return 0.35 * i; }

  // Every visit the tower falls a little differently: where it breaks, how far it tips
  // before it comes apart, how hard it falls and how much the blocks scatter.
  var seed = 1 + Math.floor(Math.random() * 2147483645);
  function rand() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  var STUMP = 3 + Math.floor(rand() * 3);  // the lowest 3 to 5 layers stay standing
  var BREAK = 0.4 + 0.45 * rand();         // tilt (radians) at which it comes apart
  var PULL = 20 + 14 * rand();             // how hard it falls
  var SCATTER = 0.4 + 1.8 * rand();        // how much the single blocks fly apart
  var ROCK = 0.02 + 0.025 * rand();        // how strongly it wobbles first
  var HOME = { x: 172, y: FLOOR - LH / 2 };                       // the extra block, on the floor
  var TOP = { x: TX + off(LAYERS - 1) + 3, y: FLOOR - LAYERS * LH - LH / 2 }; // ...and where it goes, 3 off

  // Timeline, seconds.
  var PLACED = 2.85;                   // the arm lets go of the block on top
  var WOBBLE = 3.3, TIP = 4.3;         // the tower rocks, then starts to fall
  var END = 8.0;

  var P = {
    away:  { x: 70,  y: 30 },          // arm starts swung away
    above: { x: HOME.x, y: 190 },
    pick:  { x: HOME.x, y: HOME.y - HOLD },
    lift:  { x: 230, y: 10 },          // control point of the arc
    over:  { x: TOP.x, y: TOP.y - HOLD - 40 },
    place: { x: TOP.x, y: TOP.y - HOLD },
    rest:  { x: 150, y: 66 }
  };

  var el = {};
  ["l1", "l1i", "l2", "l2i", "elbow", "grip", "fL", "fR", "tower",
   "h-shoulder", "h-elbow", "h-grip"].forEach(function (id) {
    el[id] = document.getElementById(id);
  });

  // --- small maths helpers ---
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function part(t, a, b) { return clamp01((t - a) / (b - a)); }   // 0..1 progress inside [a, b]
  function easeInOut(p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; }
  function mix(a, b, p) { return a + (b - a) * p; }
  function mixPt(a, b, p) { return { x: mix(a.x, b.x, p), y: mix(a.y, b.y, p) }; }
  function arc(a, c, b, p) { // quadratic Bézier: a smooth lift through c
    return mixPt(mixPt(a, c, p), mixPt(c, b, p), p);
  }
  function wrapAngle(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a <= -Math.PI) a += 2 * Math.PI; return a; }
  function deg(a) { return Math.round(a * 180 / Math.PI); }

  // Elbow position for a wrist target ("elbow up", like a real desk arm).
  function elbowFor(w) {
    var dx = w.x - SHOULDER.x, dy = w.y - SHOULDER.y;
    var d = Math.min(Math.hypot(dx, dy), L1 + L2 - 0.01);
    var a = Math.atan2(dy, dx);
    var b = Math.acos((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d));
    return { x: SHOULDER.x + L1 * Math.cos(a - b), y: SHOULDER.y + L1 * Math.sin(a - b) };
  }

  // --- the blocks ---
  var blocks = [];
  function addBlock(x, y, w, layer, isNew) {
    var r = document.createElementNS(NS, "rect");
    r.setAttribute("class", isNew ? "block new" : "block");
    r.setAttribute("x", -w / 2); r.setAttribute("y", -LH / 2);
    r.setAttribute("width", w); r.setAttribute("height", LH);
    r.setAttribute("rx", 1.5);
    el.tower.appendChild(r);
    blocks.push({ el: r, x0: x, y0: y, x: x, y: y, a: 0, w: w, h: LH, layer: layer, isNew: isNew,
                  vx: 0, vy: 0, va: 0, free: false, still: layer < STUMP, touch: false });
  }
  for (var i = 0; i < LAYERS; i++) {
    var cx = TX + off(i), cy = FLOOR - i * LH - LH / 2;
    if (i % 2 === 0) addBlock(cx, cy, BW, i, false);
    else [-16.5, 0, 16.5].forEach(function (d) { addBlock(cx + d, cy, EW, i, false); });
  }
  addBlock(TOP.x, TOP.y, BW, LAYERS, true);
  var extra = blocks[blocks.length - 1];
  var upper = blocks.filter(function (b) { return b.layer >= STUMP; });

  // Half width and half height of a turned block's bounding box.
  function extents(b) {
    var c = Math.abs(Math.cos(b.a)), s = Math.abs(Math.sin(b.a));
    b.ex = b.w / 2 * c + b.h / 2 * s;
    b.ey = b.w / 2 * s + b.h / 2 * c;
  }
  blocks.forEach(extents);

  // The tower above the stump rocks and falls as one piece, around the corner of the
  // layer it stands on, then breaks into single blocks.
  var theta = 0, omega = 0, broken = false;
  function pivot() {
    return { x: TX + off(STUMP) + (theta >= 0 ? BW / 2 : -BW / 2), y: FLOOR - STUMP * LH };
  }
  function placeRigid() {
    var p = pivot(), c = Math.cos(theta), s = Math.sin(theta);
    upper.forEach(function (b) {
      var rx = b.x0 - p.x, ry = b.y0 - p.y;
      b.x = p.x + rx * c - ry * s;
      b.y = p.y + rx * s + ry * c;
      b.a = theta;
    });
  }
  function breakApart() {
    broken = true;
    var p = pivot();
    upper.forEach(function (b) {
      b.free = true;
      b.vx = -omega * (b.y - p.y) + 14 * SCATTER * (rand() - 0.3);
      b.vy = omega * (b.x - p.x) - 8 * SCATTER * rand();
      b.va = omega * (0.8 + 0.4 * SCATTER * rand());
    });
  }

  var G = 1400, DT = 1 / 120;
  function stepFree(b) {
    var wasBottom = b.y + b.ey;
    b.vy += G * DT;
    b.x += b.vx * DT; b.y += b.vy * DT; b.a += b.va * DT;
    extents(b);
    // The floor, or the top of a block below that is lying or standing still,
    // but only one this block was above a moment ago (so overlapping blocks don't pop up).
    var ground = FLOOR;
    blocks.forEach(function (o) {
      if (o === b || !(o.still || o.touch) || o.y <= b.y) return;
      var top = o.y - o.ey;
      if (wasBottom > top + 2) return;
      if (Math.abs(b.x - o.x) < b.ex + o.ex - 3) ground = Math.min(ground, top);
    });
    b.touch = b.y + b.ey >= ground;
    if (b.touch) {
      b.y = ground - b.ey;
      b.vy = b.vy > 60 ? -b.vy * 0.15 : 0;
      b.vx *= Math.max(0, 1 - 6 * DT);
      b.va *= 0.8;
      // Tip over onto a flat side.
      var flat = Math.round(b.a / (b.w > 30 ? Math.PI : Math.PI / 2)) * (b.w > 30 ? Math.PI : Math.PI / 2);
      b.a += (flat - b.a) * Math.min(1, 8 * DT);
      if (Math.abs(b.vx) < 4 && b.vy === 0 && Math.abs(flat - b.a) < 0.01) {
        b.a = flat; b.free = false; b.still = true; extents(b);
      }
    }
    if (b.x + b.ex > RIGHT) { b.x = RIGHT - b.ex; b.vx = -Math.abs(b.vx) * 0.3; }
  }

  var simT = 0;
  function stepSim(t) {
    if (t < WOBBLE) return;
    if (t < TIP) {
      // Rocking back and forth, a bit more each time: three swings in one second.
      var s = part(t, WOBBLE, TIP), A = 0.006 + ROCK * s;
      theta = A * Math.sin(6 * Math.PI * s);
      omega = ROCK * Math.sin(6 * Math.PI * s) + A * 6 * Math.PI * Math.cos(6 * Math.PI * s);
      placeRigid();
    } else if (!broken) {
      omega += PULL * Math.sin(theta + 0.05) * DT;
      theta += omega * DT;
      placeRigid();
      if (theta > BREAK) breakApart();
    } else {
      upper.forEach(function (b) { if (b.free) stepFree(b); });
    }
  }
  function advance(t) {
    while (simT + DT <= t) { stepSim(simT); simT += DT; }
  }

  function drawBlocks() {
    blocks.forEach(function (b) {
      b.el.setAttribute("transform", "translate(" + b.x.toFixed(2) + " " + b.y.toFixed(2) + ") rotate(" + (b.a * 180 / Math.PI).toFixed(2) + ")");
    });
  }

  // --- the arm ---
  function pose(t) {
    var wrist, grip = OPEN;
    if (t < 0.8)       wrist = mixPt(P.away, P.above, easeInOut(part(t, 0, 0.8)));
    else if (t < 1.15) wrist = mixPt(P.above, P.pick, easeInOut(part(t, 0.8, 1.15)));
    else if (t < 1.4)  wrist = P.pick;
    else if (t < 2.5)  wrist = arc(P.pick, P.lift, P.over, easeInOut(part(t, 1.4, 2.5)));
    else if (t < PLACED) wrist = mixPt(P.over, P.place, easeInOut(part(t, 2.5, PLACED)));
    else if (t < 3.05) wrist = P.place;
    else               wrist = mixPt(P.place, P.rest, easeInOut(part(t, 3.05, 3.9)));

    if (t >= 1.15) grip = mix(OPEN, SHUT, part(t, 1.15, 1.4));   // close on the block
    if (t >= PLACED) grip = mix(SHUT, OPEN, part(t, PLACED, 3.05)); // let go
    return { wrist: wrist, grip: grip };
  }

  function setLine(line, a, b) {
    line.setAttribute("x1", a.x); line.setAttribute("y1", a.y);
    line.setAttribute("x2", b.x); line.setAttribute("y2", b.y);
  }

  function drawArm(e, w, grip) {
    setLine(el.l1, SHOULDER, e); setLine(el.l1i, SHOULDER, e);
    setLine(el.l2, e, w);        setLine(el.l2i, e, w);
    el.elbow.setAttribute("cx", e.x); el.elbow.setAttribute("cy", e.y);
    el["h-shoulder"].setAttribute("cx", e.x); el["h-shoulder"].setAttribute("cy", e.y);
    el.grip.setAttribute("transform", "translate(" + w.x + " " + w.y + ")");
    el.fL.setAttribute("transform", "translate(" + -grip + " 0)");
    el.fR.setAttribute("transform", "translate(" + grip + " 0)");
  }

  function draw(t) {
    var s = pose(t);
    drawArm(elbowFor(s.wrist), s.wrist, s.grip);
    advance(t);
    // The extra block: on the floor, then carried, then part of the tower.
    if (t < 1.4)         { extra.x = HOME.x; extra.y = HOME.y; }
    else if (t < PLACED) { extra.x = s.wrist.x; extra.y = s.wrist.y + HOLD; }
    else if (t < WOBBLE) { extra.x = TOP.x; extra.y = TOP.y; }
    drawBlocks();
  }

  // People who asked their system for less motion get no show and no animated gripper.
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // --- the arm is yours: three degrees of freedom ---
  // a1: shoulder angle (absolute), a2: elbow angle (relative to the upper arm), grip: finger gap.
  var live = false, a1 = 0, a2 = 0, grip = OPEN, gripTo = OPEN, gripFrame = 0;

  function joints(n1, n2) {
    var e = { x: SHOULDER.x + L1 * Math.cos(n1), y: SHOULDER.y + L1 * Math.sin(n1) };
    var w = { x: e.x + L2 * Math.cos(n1 + n2), y: e.y + L2 * Math.sin(n1 + n2) };
    return { e: e, w: w };
  }
  // Keep the arm above the floor (fingers included) and not folded onto itself. Upwards and sideways
  // it may reach over the text around it; the stage sits on top of the page for that.
  function allowed(j, n2) {
    return Math.abs(n2) <= 2.6 && j.e.y <= FLOOR - 16 && j.w.y <= FLOOR - 40;
  }
  function setAngles(n1, n2) {
    n1 = wrapAngle(n1); n2 = wrapAngle(n2);
    if (!allowed(joints(n1, n2), n2)) return;
    a1 = n1; a2 = n2;
    drawLive();
  }
  function drawLive() {
    var j = joints(a1, a2);
    drawArm(j.e, j.w, grip);
    el["h-shoulder"].setAttribute("aria-valuenow", deg(-a1));
    el["h-elbow"].setAttribute("aria-valuenow", deg(-a2));
  }
  function setGrip(open) {
    gripTo = open ? OPEN : CLOSED;
    el["h-grip"].setAttribute("aria-checked", open ? "true" : "false");
    el["h-grip"].setAttribute("aria-label", open ? "Gripper open" : "Gripper closed");
    if (calm) { grip = gripTo; drawLive(); return; }
    if (!gripFrame) gripFrame = requestAnimationFrame(stepGrip);
  }
  function stepGrip() {
    grip += (gripTo - grip) * 0.22;
    if (Math.abs(gripTo - grip) < 0.3) { grip = gripTo; gripFrame = 0; }
    else gripFrame = requestAnimationFrame(stepGrip);
    drawLive();
  }

  function goLive() {
    if (live) return;
    live = true;
    var e = elbowFor(P.rest);
    a1 = Math.atan2(e.y - SHOULDER.y, e.x - SHOULDER.x);
    a2 = wrapAngle(Math.atan2(P.rest.y - e.y, P.rest.x - e.x) - a1);
    grip = gripTo = OPEN;
    drawLive();
    ["h-shoulder", "h-elbow", "h-grip"].forEach(function (id) { el[id].setAttribute("tabindex", "0"); });
    if (stage) stage.classList.add("live");
  }

  // Pointer position in the drawing's own coordinates.
  function svgPoint(ev) {
    var m = svg.getScreenCTM().inverse();
    return { x: m.a * ev.clientX + m.c * ev.clientY + m.e, y: m.b * ev.clientX + m.d * ev.clientY + m.f };
  }

  var drag = null; // { which, id, from, moved }
  function down(which) {
    return function (ev) {
      if (ev.button > 0) return;
      ev.preventDefault();
      skip(); goLive();
      drag = { which: which, id: ev.pointerId, from: svgPoint(ev), moved: false };
      try { ev.currentTarget.setPointerCapture(ev.pointerId); } catch (err) { /* old browsers */ }
    };
  }
  function move(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    var p = svgPoint(ev);
    if (Math.hypot(p.x - drag.from.x, p.y - drag.from.y) > 3) drag.moved = true;
    if (drag.which === "shoulder") {
      setAngles(Math.atan2(p.y - SHOULDER.y, p.x - SHOULDER.x), a2);
    } else if (drag.which === "elbow") {
      var e = joints(a1, a2).e;
      setAngles(a1, Math.atan2(p.y - e.y, p.x - e.x) - a1);
    }
  }
  function up(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    if (drag.which === "grip" && !drag.moved) setGrip(gripTo !== OPEN);
    drag = null;
  }
  [["h-shoulder", "shoulder"], ["h-elbow", "elbow"], ["h-grip", "grip"]].forEach(function (h) {
    var node = el[h[0]];
    node.addEventListener("pointerdown", down(h[1]));
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerup", up);
    node.addEventListener("pointercancel", up);
  });

  // Keyboard: arrows turn the focused joint by 5°, Enter or Space opens/closes the gripper.
  var STEP = 5 * Math.PI / 180;
  function keys(which) {
    return function (ev) {
      var k = ev.key, d = 0;
      if (which === "grip") {
        if (k !== "Enter" && k !== " ") return;
        ev.preventDefault(); setGrip(gripTo !== OPEN); return;
      }
      if (k === "ArrowUp" || k === "ArrowRight") d = -STEP;      // up = counter-clockwise on screen
      else if (k === "ArrowDown" || k === "ArrowLeft") d = STEP;
      else return;
      ev.preventDefault();
      if (which === "shoulder") setAngles(a1 + d, a2); else setAngles(a1, a2 + d);
    };
  }
  el["h-shoulder"].addEventListener("keydown", keys("shoulder"));
  el["h-elbow"].addEventListener("keydown", keys("elbow"));
  el["h-grip"].addEventListener("keydown", keys("grip"));

  // --- the show ---
  // Our own clock: it only moves while frames are actually drawn, and never jumps more
  // than 1/20 s per frame. So if the page loads in a background tab (a link opened from
  // a chat app, say), the show waits instead of being over before anyone looks.
  var SPEED = 0.85;                  // the show runs a bit slower than real time: about 9.4 s
  var t = 0, last = 0, frame = 0, started = false, finished = false;
  function tick(now) {
    if (last) t += Math.min((now - last) / 1000, 0.05) * SPEED;
    last = now;
    draw(Math.min(t, END));
    if (t < END) frame = requestAnimationFrame(tick);
    else { frame = 0; finished = true; goLive(); }
  }
  function play() {
    if (started || finished) return;
    started = true;
    frame = requestAnimationFrame(tick);
  }
  function skip() {
    if (finished) return;
    cancelAnimationFrame(frame);
    frame = 0; finished = true;
    draw(END);
    goLive();
  }

  if (calm) { finished = true; draw(END); goLive(); return; }

  draw(0); // start pose: tower standing, the extra block on the floor, arm swung away

  // Start only once the scene is actually on screen (half of it at least).
  if (!("IntersectionObserver" in window)) play();
  else {
    var seen = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) { seen.disconnect(); play(); }
    }, { threshold: 0.5 });
    seen.observe(svg);
  }

  // Plays once per visit. Click anywhere (or Esc) jumps to the end.
  document.addEventListener("click", skip);
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") skip(); });
})();
