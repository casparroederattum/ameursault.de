// The 28 days as a matrix of buttons (so-101.html). A click shows only that day.
// It is built from the <section class="day" data-days="9-12" data-title="..."> blocks, so a new day only needs its section.
// Without JavaScript the matrix stays away and all days are listed one below the other.
(() => {
  const TOTAL = 28;
  const WEEK = 7;
  const nav = document.querySelector(".days");
  const sections = Array.from(document.querySelectorAll(".day"));
  if (!nav || !sections.length) return;

  const range = (s) => {
    const [a, b] = s.dataset.days.split("-").map(Number);
    return [a, b || a];
  };
  const label = (s) => "Day " + s.dataset.days;
  const byDay = {};
  sections.forEach((s) => {
    const [a, b] = range(s);
    for (let d = a; d <= b; d++) byDay[d] = s;
  });

  // Days that share an entry are one connected block. A block that runs over the end of a week
  // (14-15) is drawn in two parts, each open on the side where it goes on.
  const cells = [];
  const list = document.createElement("ol");
  for (let d = 1; d <= TOTAL; ) {
    const s = byDay[d];
    const [first, last] = s ? range(s) : [d, d];
    const end = Math.min(last, Math.ceil(d / WEEK) * WEEK); // last day of this block in this row
    const cell = document.createElement(s ? "a" : "span");
    for (let n = d; n <= end; n++) {
      const num = document.createElement("b");
      num.textContent = n;
      cell.append(num);
    }
    const li = document.createElement("li");
    li.style.setProperty("--n", end - d + 1);
    if (s) {
      cell.href = "#" + s.id;
      cell.setAttribute("aria-label", label(s) + ": " + s.dataset.title);
      if (d > first) cell.classList.add("from-before");
      if (end < last) cell.classList.add("goes-on");
      cell.addEventListener("click", (e) => go(e, s, false));
      cell.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") preview(s); });
      cell.addEventListener("pointerleave", () => preview(null));
      cell.addEventListener("focus", () => { if (cell.matches(":focus-visible")) preview(s); });
      cell.addEventListener("blur", () => preview(null));
      cells.push([cell, s]);
    }
    li.append(cell);
    list.append(li);
    d = end + 1;
  }
  nav.append(list);

  // One line under the matrix: the title of the open day, or of the day under the mouse.
  const line = document.createElement("p");
  line.className = "days-title";
  const title = document.createElement("span");
  const start = document.createElement("a");
  start.href = "#" + sections[0].id;
  start.textContent = "Start at Day 1";
  start.addEventListener("click", (e) => go(e, sections[0], false));
  line.append(title, start);
  nav.append(line);
  let current = null;
  function preview(section) {
    const s = section || current;
    const day = document.createElement("b");
    day.textContent = label(s);
    title.replaceChildren(day, " " + s.dataset.title);
    cells.forEach(([c, other]) => c.classList.toggle("hover", other === section));
  }
  nav.hidden = false;

  // "previous / next" under every day
  sections.forEach((s, i) => {
    const row = document.createElement("p");
    row.className = "day-steps";
    [[sections[i - 1], "← ", ""], [sections[i + 1], "", " →"]].forEach(([to, before, after]) => {
      if (!to) return row.append(document.createElement("span"));
      const a = document.createElement("a");
      a.href = "#" + to.id;
      a.textContent = before + label(to) + after;
      a.addEventListener("click", (e) => go(e, to, true));
      row.append(a);
    });
    s.append(row);
    const h = document.createElement("h2"); // for screen readers
    h.className = "sr-only";
    h.textContent = label(s) + ": " + s.dataset.title;
    s.prepend(h);
  });

  function show(section) {
    current = section;
    preview(null);
    start.hidden = section === sections[0];
    sections.forEach((s) => {
      const on = s === section;
      s.hidden = !on;
      if (!on) s.querySelectorAll("video").forEach((v) => v.pause());
    });
    cells.forEach(([cell, s]) => {
      if (s === section) cell.setAttribute("aria-current", "true");
      else cell.removeAttribute("aria-current");
    });
    window.dispatchEvent(new Event("resize")); // the margin notes measure themselves again
  }

  function go(e, section, toTop) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // open in a new tab as usual
    e.preventDefault();
    if (location.hash !== "#" + section.id) history.pushState(null, "", "#" + section.id);
    show(section);
    if (toTop) nav.scrollIntoView({ block: "start" });
  }

  // "#day-10" also finds the entry for days 9-12
  function fromHash() {
    const m = /^#day-(\d+)/.exec(location.hash);
    return m && byDay[Number(m[1])];
  }

  show(fromHash() || sections[sections.length - 1]);
  window.addEventListener("popstate", () => show(fromHash() || sections[sections.length - 1]));
  // once the page is there, fetch the pictures of the other days, so a click shows them at once
  window.addEventListener("load", () => document.querySelectorAll(".day img").forEach((i) => { i.loading = "eager"; }));
  if (fromHash()) window.addEventListener("load", () => nav.scrollIntoView({ block: "start" }));
})();
