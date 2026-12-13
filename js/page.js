// Page behaviour: project cards + overlay, Substack posts, fade-in.
// Everything is built with textContent (never innerHTML), so text from the feed can't inject code.
(function () {
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Tiny helper: make an element with a class and some text.
  function make(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function safeUrl(u) { return /^https?:\/\//.test(u || "") ? u : null; }

  // --- fade-in on scroll ---
  var revealer = ("IntersectionObserver" in window && !calm)
    ? new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add("in"); revealer.unobserve(e.target); }
        });
      }, { rootMargin: "0px 0px -8% 0px" })
    : null;
  function reveal(node) {
    if (revealer) revealer.observe(node); else node.classList.add("in");
  }
  document.querySelectorAll(".reveal, .dots").forEach(reveal);

  // --- section bar: mark the section whose heading has passed the middle of the screen ---
  var tocLinks = document.querySelectorAll(".toc a");
  if (tocLinks.length) {
    var ids = [], byId = {};
    tocLinks.forEach(function (a) { var id = a.getAttribute("href").slice(1); ids.push(id); byId[id] = a; });
    var mark = function (id) {
      tocLinks.forEach(function (a) { a.classList.remove("on"); a.removeAttribute("aria-current"); });
      byId[id].classList.add("on");
      byId[id].setAttribute("aria-current", "location");
    };
    // After a click the clicked section stays marked until the jump has stopped, even when the
    // page can't scroll far enough to bring it to the middle (Papers and Links near the end).
    var held = false, holdTimer;
    var update = function () {
      if (held) { clearTimeout(holdTimer); holdTimer = setTimeout(function () { held = false; }, 200); return; }
      var line = window.innerHeight * 0.45, cur = ids[0];
      ids.forEach(function (id) { var el = document.getElementById(id); if (el && el.getBoundingClientRect().top <= line) cur = id; });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = ids[ids.length - 1];
      mark(cur);
    };
    tocLinks.forEach(function (a) {
      a.addEventListener("click", function () { held = true; holdTimer = setTimeout(function () { held = false; }, 1000); mark(a.getAttribute("href").slice(1)); });
    });
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; update(); });
    }, { passive: true });
    update();
  }

  // --- signature: draws itself the first time it scrolls into view, then stays ---
  // img/signature.png holds the ink in red and, in green, when each pixel was drawn
  // (0 to 255 over the 1.73 s it took me, taken from a screen recording).
  var sig = document.getElementById("signature");
  if (sig && sig.getContext) {
    var sigImg = new Image();
    sigImg.onload = function () {
      var w = sig.width, h = sig.height, ctx = sig.getContext("2d");
      var tmp = document.createElement("canvas"); tmp.width = w; tmp.height = h;
      var tctx = tmp.getContext("2d"); tctx.drawImage(sigImg, 0, 0);
      var src = tctx.getImageData(0, 0, w, h).data, out = ctx.createImageData(w, h), d = out.data;
      function show(upTo) {  // black ink for every pixel drawn by time upTo (0..255)
        for (var i = 0; i < src.length; i += 4) d[i + 3] = (src[i] && src[i + 1] <= upTo) ? src[i] : 0;
        ctx.putImageData(out, 0, 0);
      }
      if (calm || !("IntersectionObserver" in window)) { show(255); return; }
      var seen = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        seen.disconnect();
        var start = performance.now();
        (function step(now) {
          var p = Math.min(1, (now - start) / 1730);
          show(Math.round(p * 255));
          if (p < 1) requestAnimationFrame(step);
        })(start);
      }, { threshold: 0.6 });
      seen.observe(sig);
    };
    sigImg.src = "img/signature.png";
  }

  // --- projects ---
  var dialog = document.getElementById("project-dialog");
  var lastCard = null;

  function openProject(p, card, withLine) {
    lastCard = card;
    document.getElementById("sheet-title").textContent = p.title;
    var body = document.getElementById("sheet-body");
    body.replaceChildren();
    if (withLine && p.line) body.appendChild(make("p", "lead", p.line));
    (p.more || []).forEach(function (s) { body.appendChild(paragraph(s)); });
    // Pictures inside the overlay are only created (and downloaded) when it opens.
    (p.gallery || []).forEach(function (g) {
      var fig = make("figure", g.photo ? "shot photo" : "shot"); // photo: shown whole, not as a film strip
      var box = make("div", "shot-box");  // scrolls sideways if the picture is wider than the sheet
      box.tabIndex = 0;
      box.setAttribute("role", "region");
      box.setAttribute("aria-label", g.alt);
      box.appendChild(picture(g, "eager"));
      fig.appendChild(box);
      function edge() { box.classList.toggle("more-right", box.scrollLeft + box.clientWidth < box.scrollWidth - 2); }
      box.addEventListener("scroll", edge, { passive: true });
      requestAnimationFrame(edge); // once the sheet is open and has a width
      if (g.caption) fig.appendChild(make("figcaption", null, g.caption));
      body.appendChild(fig);
    });
    var links = document.getElementById("sheet-links");
    links.replaceChildren();
    (p.links || []).forEach(function (l) {
      var url = safeUrl(l.url);
      if (!url) return;
      var a = make("a", null, l.label + " ↗");
      a.href = url;
      a.target = "_blank";  // the arrow promises a new tab
      a.rel = "noopener";
      links.appendChild(a);
    });
    dialog.showModal();
  }

  // A paragraph of the overlay: plain text, or { text, link: { words, url } }, where those
  // words inside the text become a link.
  function paragraph(s) {
    if (typeof s === "string") return make("p", null, s);
    var p = make("p"), url = s.link && safeUrl(s.link.url), at = url ? s.text.indexOf(s.link.words) : -1;
    if (at < 0) { p.textContent = s.text; return p; }
    var a = make("a", null, s.link.words);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    p.append(s.text.slice(0, at), a, s.text.slice(at + s.link.words.length));
    return p;
  }

  function picture(im, loading) {
    var img = document.createElement("img");
    img.src = im.src;
    img.alt = im.alt || "";
    if (im.width) img.width = im.width;
    if (im.height) img.height = im.height;
    img.loading = loading;
    img.decoding = "async";
    return img;
  }

  // A cover with a video: the picture (im.src) always shows; the video lies on top of it and
  // is only visible while the mouse is over the card. No sound, no controls.
  // Screens without a mouse (phones, tablets) and "reduce motion" only get the picture.
  function coverVideo(im, card) {
    var still = picture(im, "lazy");
    if (calm || !window.matchMedia("(hover: hover)").matches) { still.className = "cover"; return still; }
    var box = make("div", "cover cover-media");
    var v = document.createElement("video");
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.preload = "metadata";
    v.setAttribute("aria-hidden", "true");  // the picture's alt text describes it
    v.src = im.video;
    box.append(still, v);
    function play() {
      if (v.ended) v.currentTime = 0;
      var r = v.play();
      if (r && r.catch) r.catch(function () {});  // not allowed: the picture stays
    }
    function stop() { v.pause(); box.classList.remove("on"); }
    v.addEventListener("playing", function () { box.classList.add("on"); });
    v.addEventListener("ended", function () { box.classList.remove("on"); });
    card.addEventListener("mouseenter", play);
    card.addEventListener("mouseleave", stop);
    return box;
  }

  function cardFor(p, i) {
    var li = make("li", "reveal");
    li.style.transitionDelay = (i % 2) * 80 + "ms"; // neighbours arrive one after another
    // <article> keeps the heading a real heading; the title button opens the overlay.
    var card = make("article", "card");
    if (p.image && p.image.video) card.appendChild(coverVideo(p.image, card));
    else if (p.image) {
      var cover = picture(p.image, "lazy");
      cover.className = "cover";
      card.appendChild(cover);
    }
    var h4 = make("h4");
    var open;
    if (p.page) {  // a project with its own page: the title is a link to it, no overlay
      open = make("a", null, p.title);
      open.href = p.page;
    } else {
      open = make("button", null, p.title);
      open.type = "button";
      open.setAttribute("aria-haspopup", "dialog");
      open.addEventListener("click", function () { openProject(p, open); });
    }
    h4.appendChild(open);
    card.appendChild(h4);
    card.appendChild(make("p", null, p.line));
    card.appendChild(make("span", "more", "Read more"));
    li.appendChild(card);
    return li;
  }

  // Projects without a group: a small oval with just the name. It opens the same overlay,
  // which then starts with the one-line description, since the pill doesn't show it.
  function pillFor(p, i) {
    var li = make("li", "reveal");
    li.style.transitionDelay = i * 60 + "ms";
    var open = make("button", "pill", p.title);
    open.type = "button";
    open.title = p.line || "";
    open.setAttribute("aria-haspopup", "dialog");
    open.addEventListener("click", function () { openProject(p, open, true); });
    li.appendChild(open);
    return li;
  }

  if (dialog) {
    document.getElementById("sheet-close").addEventListener("click", function () { dialog.close(); });
    // The dialog box itself has no padding, so a click whose target is the <dialog> is the backdrop.
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", function () { if (lastCard) lastCard.focus(); });
  }

  fetch("projects.json", { cache: "no-cache" })
    .then(function (r) { return r.json(); })
    .then(function (projects) {
      // Projects with a "group" are shown together under that name, groups in the order they
      // first appear in projects.json; projects without one come last, under "More projects".
      var box = document.getElementById("cards");
      var groups = [], byName = {};
      projects.forEach(function (p) {
        var name = p.group || "More projects";
        if (!byName[name]) { byName[name] = []; groups.push(name); }
        byName[name].push(p);
      });
      if (byName["More projects"]) { groups.splice(groups.indexOf("More projects"), 1); groups.push("More projects"); }
      groups.forEach(function (name) {
        box.appendChild(make("h3", "group reveal", name));
        var small = name === "More projects";
        var list = make("ul", small ? "pills" : "cards");
        byName[name].forEach(function (p, i) { list.appendChild(small ? pillFor(p, i) : cardFor(p, i)); });
        box.appendChild(list);
      });
      box.querySelectorAll(".reveal").forEach(reveal);
    })
    .catch(function () { /* the noscript-style fallback text is enough; nothing to break */ });

  // --- writing (posts.json is written by scripts/fetch_substack.py) ---
  fetch("posts.json", { cache: "no-cache" })
    .then(function (r) { return r.json(); })
    .then(function (posts) {
      if (!Array.isArray(posts) || posts.length === 0) return; // keep "Learning it right now."
      var list = document.getElementById("posts");
      list.replaceChildren();
      posts.slice(0, 5).forEach(function (post) {
        var url = safeUrl(post.link);
        if (!url) return;
        var li = make("li");
        var a = make("a");
        a.href = url;
        var date = new Date(post.date);
        var time = make("time", null, isNaN(date) ? "" :
          date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }));
        if (!isNaN(date)) time.dateTime = post.date;
        a.appendChild(time);
        a.appendChild(make("span", null, post.title));
        li.appendChild(a);
        list.appendChild(li);
      });
      document.getElementById("substack-cta").textContent = "Subscribe on Substack";
    })
    .catch(function () { /* no posts file: the default text stays */ });

})();
