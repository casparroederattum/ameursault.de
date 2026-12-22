// The lighthouse on the hills at the bottom of every page turns: a beam of big grey pixels
// sweeps left and right, and once per turn it shines straight at you: a short glint. Stands still (no beam) for visitors who asked for less motion.
(function () {
  var hills = document.querySelector(".horizon");
  if (!hills || !("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  var PX = 3, ABOVE = 60;  // size of one pixel; how far the beam may reach above the hills
  var canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  var w, h, lampX, lampY, scale, visible = false, last = 0;
  canvas.className = "beam";
  hills.appendChild(canvas);

  // Ordered dithering: a pixel is drawn if the light there beats its number in this 4x4 grid.
  var GRID = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function size() {
    var W = hills.clientWidth, H = hills.clientHeight, pic = H * 8;  // img/horizon.png is 8 times as wide as high
    w = canvas.width = Math.ceil(W / PX);
    h = canvas.height = Math.ceil((H + ABOVE) / PX);
    canvas.style.height = h * PX + "px";
    lampX = ((W - pic) / 2 + pic * 0.7333) / PX;  // where the lamp is in the picture
    lampY = h - H * 0.71 / PX;
    scale = Math.min(1, H / 180);  // the hills are lower on phones, so the glint is smaller too
  }

  function turn(now) {
    if (!visible) return;
    requestAnimationFrame(turn);
    if (now - last < 60) return;  // few frames a second, so it moves in steps
    last = now;
    var side = Math.cos(now / 1250), dir = side < 0 ? -1 : 1, reach = Math.abs(side) * w * 0.45;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    for (var d = 4; d < reach; d++) {
      var x = Math.round(lampX + dir * d), half = 1 + d * 0.11, mid = lampY - d * 0.05;
      if (x < 0 || x >= w) continue;
      for (var y = Math.max(0, Math.floor(mid - half)); y <= mid + half; y++) {
        var light = 0.42 * (1 - d / reach) * (1 - Math.abs(y - mid) / (half + 1));
        if (light > (GRID[(y & 3) * 4 + (x & 3)] + 0.5) / 16) ctx.fillRect(x, y, 1, 1);
      }
    }
    // The beam is short twice per turn: once it points at the viewer, once away. Only the first one glints.
    if (Math.sin(now / 1250) > 0 && Math.abs(side) < 0.24) glint(1 - Math.abs(side) / 0.24);
  }

  // A small, even star of pixels around the lamp with a white middle; power goes from 0 to 1 and back.
  function glint(power) {
    var cx = Math.round(lampX - 0.5), cy = Math.round(lampY - 0.5), ray = (3 + 9 * power) * scale, glow = (1 + 4 * power) * scale;
    for (var y = -12; y <= 12; y++) {
      for (var x = -12; x <= 12; x++) {
        var ax = Math.abs(x), ay = Math.abs(y), far = Math.sqrt(x * x + y * y);
        if (y > 0 && ax < 3 * scale) continue;  // the tower stays clean
        var on = (ax + ay) % 2 === 0 && (far <= glow || ((!x || !y) && far <= ray) || (ax === ay && !(ax % 2) && far <= ray * 0.7));
        if (!on) continue;
        ctx.clearRect(cx + x, cy + y, 1, 1);  // not twice as dark where the beam is
        ctx.fillRect(cx + x, cy + y, 1, 1);
      }
    }
    ctx.fillStyle = "#fff";
    ctx.fillRect(cx - 1, cy, 3, 1);
    ctx.fillRect(cx, cy - 1, 1, 3);
    if (power > 0.5 && scale > 0.8) ctx.fillRect(cx - 1, cy - 1, 3, 3);
  }

  size();
  window.addEventListener("resize", size);
  // Only draws while the hills are on the screen.
  new IntersectionObserver(function (e) {
    var was = visible;
    visible = e[e.length - 1].isIntersecting;
    if (visible && !was) requestAnimationFrame(turn);
  }).observe(hills);
})();
