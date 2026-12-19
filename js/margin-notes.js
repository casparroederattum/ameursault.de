// Desktop-only math margin notes & hand-drawn arrow placement (so-101.html).
(() => {
  const MIN_DESKTOP = 1240;

  // Measured tail/tip coordinates inside the cropped arrow PNGs.
  // arrow-top.png (885x137): tail at (0.9%, 71%), tip at (99.1%, 26%) -> intrinsic angle -4.0 deg
  // arrow-bottom.png (801x107): tail at (1.0%, 79%), tip at (99.0%, 67%) -> intrinsic angle -0.9 deg
  const ARROW_META = {
    top:    { tailX: 0.009, tailY: 0.71, aspect: 137 / 885, intrinsicRad: Math.atan2(-61, 869) },
    bottom: { tailX: 0.010, tailY: 0.79, aspect: 107 / 801, intrinsicRad: Math.atan2(-12, 785) }
  };

  function renderMath() {
    if (typeof window.renderMathInElement !== "function") return false;
    window.renderMathInElement(document.body, {
      delimiters: [
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false }
      ],
      trust: (ctx) => ctx.command === "\\htmlClass",
      strict: false,
      throwOnError: false
    });
    return true;
  }

  // Find the rightmost x coordinate of text inside paragraph `p` on the horizontal line `targetY`.
  function lineRightEdge(p, targetY) {
    const range = document.createRange();
    range.selectNodeContents(p);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
    let maxRight = 0;
    for (const r of rects) {
      const cy = r.top + r.height * 0.5;
      if (Math.abs(cy - targetY) <= r.height * 0.75) {
        if (r.right > maxRight) maxRight = r.right;
      }
    }
    return maxRight || p.getBoundingClientRect().right;
  }

  // Pick a clean anchor point (x, y) in figure-local coordinates for an inline `.note-anchor` span.
  function anchorPoint(anchor, figRect, preferLast) {
    const rects = Array.from(anchor.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
    if (!rects.length) return null;
    const lines = [];
    for (const r of rects) {
      const cy = r.top + r.height * 0.5;
      let line = lines.find((l) => Math.abs(l.cy - cy) < 6);
      if (!line) {
        line = { cy, right: r.right, top: r.top, bottom: r.bottom };
        lines.push(line);
      } else {
        line.right = Math.max(line.right, r.right);
      }
    }
    const chosen = preferLast ? lines[lines.length - 1] : lines[0];
    const p = anchor.closest("p");
    const pLineRight = p ? lineRightEdge(p, chosen.cy) : chosen.right;
    return {
      x: Math.max(chosen.right, pLineRight) - figRect.left + 10,
      y: chosen.cy - figRect.top
    };
  }

  function placeArrow(img, kind, x1, y1, x2, y2) {
    const m = ARROW_META[kind];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 20) return;

    const width = dist / 0.981;
    const height = width * m.aspect;
    const angle = Math.atan2(dy, dx) - m.intrinsicRad;

    const originX = width * m.tailX;
    const originY = height * m.tailY;

    img.style.width = `${width.toFixed(1)}px`;
    img.style.left = `${(x1 - originX).toFixed(1)}px`;
    img.style.top = `${(y1 - originY).toFixed(1)}px`;
    img.style.transformOrigin = `${originX.toFixed(1)}px ${originY.toFixed(1)}px`;
    img.style.transform = `rotate(${(angle * 180 / Math.PI).toFixed(2)}deg)`;
  }

  function layoutAll() {
    const figures = document.querySelectorAll("figure.has-margin-notes");
    if (window.innerWidth < MIN_DESKTOP) {
      figures.forEach((fig) => { fig.style.paddingBottom = ""; });
      return;
    }

    figures.forEach((fig) => {
      fig.style.paddingBottom = "";
      const figRect = fig.getBoundingClientRect();
      const figcaption = fig.querySelector("figcaption");
      const topNote = fig.querySelector(".margin-note-top");
      const botNote = fig.querySelector(".margin-note-bottom");
      const topArrow = fig.querySelector(".margin-arrow-top");
      const botArrow = fig.querySelector(".margin-arrow-bottom");
      if (!figcaption || !topNote || !botNote || !topArrow || !botArrow) return;

      const topAnchor = fig.querySelector(`.note-anchor[data-note="${topNote.dataset.note}"]`);
      const botAnchor = fig.querySelector(`.note-anchor[data-note="${botNote.dataset.note}"]`);
      if (!topAnchor || !botAnchor) return;

      const pTop = anchorPoint(topAnchor, figRect, false);
      const pBot = anchorPoint(botAnchor, figRect, true);
      if (!pTop || !pBot) return;

      const capRect = figcaption.getBoundingClientRect();
      const capTop = capRect.top - figRect.top;
      const capBottom = capRect.bottom - figRect.top;

      const topH = topNote.offsetHeight;
      const botH = botNote.offsetHeight;
      const gap = 34;

      // Keep Note 1 strictly below the figure's chart/video so shifting left never overlaps media.
      const desiredTopTargetY = pTop.y - 26;
      const topNoteTop = Math.max(capTop - 2, desiredTopTargetY - Math.min(44, topH * 0.34));
      topNote.style.top = `${topNoteTop.toFixed(1)}px`;

      // Place Note 2 below Note 1 with clean breathing room.
      const desiredBotTargetY = pBot.y + 30;
      const minBotTop = topNoteTop + topH + gap;
      const botNoteTop = Math.max(minBotTop, desiredBotTargetY - Math.min(44, botH * 0.32));
      botNote.style.top = `${botNoteTop.toFixed(1)}px`;

      // Reserve vertical space below figcaption if Note 2 extends further down, so following
      // full-width elements (lamp chart / appendix border) never overlap the shifted notes.
      const extraBottom = Math.ceil((botNoteTop + botH) - capBottom);
      if (extraBottom > 0) {
        fig.style.paddingBottom = `${extraBottom + 8}px`;
      }

      const topNoteRect = topNote.getBoundingClientRect();
      const noteLeftX = topNoteRect.left - figRect.left;
      const availWidth = Math.max(200, window.innerWidth - topNoteRect.left - 16);

      // Ensure single-line equations never clip past the right viewport edge on narrower desktops.
      [topNote, botNote].forEach((note) => {
        const mathEl = note.querySelector(".margin-note-math");
        if (!mathEl) return;
        mathEl.style.transform = "";
        mathEl.style.transformOrigin = "left center";
        const contentEl = mathEl.querySelector(".margin-note-eq-link") || mathEl.querySelector(".katex-display > .katex") || mathEl;
        const w = contentEl.getBoundingClientRect().width;
        if (w > availWidth) {
          const scale = availWidth / w;
          mathEl.style.transform = `scale(${scale.toFixed(3)})`;
        }
      });

      const tipGap = 10;

      const topMath = topNote.querySelector(".margin-note-math");
      const botMath = botNote.querySelector(".margin-note-math");
      const topTargetY = topNoteTop + (topMath ? topMath.offsetTop + topMath.offsetHeight * 0.45 : Math.min(42, topH * 0.38));
      const botTargetY = botNoteTop + (botMath ? botMath.offsetTop + botMath.offsetHeight * 0.38 : Math.min(42, botH * 0.34));

      placeArrow(topArrow, "top", pTop.x, pTop.y, noteLeftX - tipGap, topTargetY);
      placeArrow(botArrow, "bottom", pBot.x, pBot.y, noteLeftX - tipGap, botTargetY);
    });
  }

  let rafId = 0;
  function scheduleLayout() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(layoutAll);
  }

  function init() {
    renderMath();
    scheduleLayout();
    document.querySelectorAll(".margin-note-hw").forEach((img) => {
      if (!img.complete) img.addEventListener("load", scheduleLayout, { once: true });
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(scheduleLayout);
    }
    window.addEventListener("load", scheduleLayout);
    window.addEventListener("resize", scheduleLayout, { passive: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
