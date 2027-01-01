"use strict";
/* کتابونه که دریابونه — catalogue search.
   Data: data/meta.json (newest slice + shard list) loads first;
   data/shard-XX.json load lazily on first search keystroke.
   Entry format: [number, title, author, language, message_id, cover] */

const CHANNEL = "https://t.me/kitaaboona_ka_daryaaboona/";
const PAGE = 60;
const $ = (id) => document.getElementById(id);
const els = {
  q: $("q"), clear: $("clear"), status: $("status"),
  heading: $("heading"), results: $("results"),
  notfound: $("notfound"), more: $("more"), updated: $("updated"),
  countNum: $("books-count-num"), globalLoader: $("global-loader"),
  shelf: $("shelf"), viewGrid: $("view-grid"), viewShelf: $("view-shelf"),
  orbit: $("orbit"), orbitSpace: $("orbit-space"), orbitNext: $("orbit-next"),
  viewOrbit: $("view-orbit"),
  prism: $("prism"), prismStage: $("prism-stage"), prismRing: $("prism-ring"),
  prismPrev: $("prism-prev"), prismNext: $("prism-next"),
  prismMore: $("prism-more"), viewPrism: $("view-prism"),
  themeToggle: $("theme-toggle"), themeIcon: $("theme-icon"),
};

let meta = null;
let allBooks = null;      // null until shards loaded
let loadingShards = null; // in-flight promise
let view = [];            // current result list
let shown = 0;
let viewMode = "grid";    // grid | orbit (مدارونه) | prism (شیشه‌يي برج) | shelf

/* Loading: an open book, pages flipping over one by one (no text). */
const BOOK_LOADER =
  '<span class="book-loader" aria-hidden="true"><span class="book-glow"></span><span class="book-scene"><span class="book-cover"></span><span class="book-block"><span class="static-page page-left"></span><span class="static-page page-right"></span><span class="flip-sheet sheet-1"><i></i></span><span class="flip-sheet sheet-2"><i></i></span><span class="flip-sheet sheet-3"><i></i></span><span class="book-spine"></span></span></span><span class="book-shadow"></span></span>';
function showBookLoader() {
  els.status.setAttribute("aria-label", "کتابونه بارېږي");
  els.status.innerHTML = BOOK_LOADER;
}
function clearStatus() {
  els.status.removeAttribute("aria-label");
  els.status.textContent = "";
}

/* Same book loader everywhere anything loads: first load, search
   shards, searching, "more books". Cover images shimmer (CSS)
   until each cover arrives. Counter so overlapping loads nest. */
let loaderDepth = 0;
function showLoader() {
  loaderDepth++;
  if (els.globalLoader) els.globalLoader.hidden = false;
}
function hideLoader() {
  loaderDepth = Math.max(0, loaderDepth - 1);
  if (!loaderDepth && els.globalLoader) els.globalLoader.hidden = true;
}
const nextFrame = () => new Promise((r) =>
  requestAnimationFrame(() => requestAnimationFrame(r)));

/* Total books above the logo, from meta.count (the exact number of
   rows in the published shards). Counts up to it, and re-checks
   meta.json every 5 minutes so an open page updates itself when
   the daemon publishes new books. */
let shownCount = 0;
function setBooksCount(target) {
  if (!els.countNum || !Number.isFinite(target)) return;
  const from = shownCount;
  shownCount = target;
  if (from === target) {
    els.countNum.textContent = target.toLocaleString("en");
    return;
  }
  const start = performance.now(), dur = 1200;
  const step = (t) => {
    const k = Math.min(1, (t - start) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    els.countNum.textContent =
      Math.round(from + (target - from) * eased).toLocaleString("en");
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
async function refreshCount() {
  try {
    const m = await fetch("data/meta.json", { cache: "no-store" })
      .then((r) => r.json());
    if (m && Number.isFinite(m.count)) {
      setBooksCount(m.count);
      if (m.updated) els.updated.textContent = "وروستی تازه کول: " + m.updated;
    }
  } catch (e) { /* keep the last shown count */ }
}

/* Spacing-insensitive normalisation, shared rules with the bot:
   strip spaces/ZWNJ/tatweel/diacritics, unify Arabic/Pashto letter
   variants, fold Arabic-Indic digits to Latin, lowercase. */
function norm(s) {
  if (!s) return "";
  return String(s)
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[‌‍ـ\s]+/g, "")
    .replace(/ي/g, "ی").replace(/ك/g, "ک")
    .replace(/ة/g, "ه").replace(/ؤ/g, "و")
    .replace(/ئ/g, "ی").replace(/ى/g, "ی")
    .replace(/[أإآ]/g, "ا")
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
    .toLowerCase();
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function card(b) {
  const [n, t, a, l, m, cover] = b;
  const coverHtml = cover
    ? `<img class="cover cover-loading" loading="lazy" src="covers/${n}.jpg" alt="" onload="this.classList.remove('cover-loading')" onerror="this.classList.remove('cover-loading')">`
    : `<div class="cover-fallback">${esc(t)}</div>`;
  return `<a class="card" href="${CHANNEL}${m}" target="_blank" rel="noopener">
    ${coverHtml}
    <div class="card-body">
      <span class="book-num">کتاب نمبر ${n}</span>
      <h3 class="book-title">${esc(t)}</h3>
      ${(a || l) ? `<div class="book-meta">
        ${a ? `<p class="book-author">لیکوال: ${esc(a)}</p>` : ""}
        ${l ? `<p class="book-language">ژبه: ${esc(l)}</p>` : ""}
      </div>` : ""}
    </div>
  </a>`;
}

/* 3D shelf: the same shown books as upright spines on wooden
   planks; clicking a spine opens that book in the channel,
   exactly like clicking its card. */
const SPINE_COLORS = ["#0b3d2e", "#14532d", "#5c4033", "#7a2e2e",
  "#1e3a5f", "#3d405b", "#6b4e16", "#264653", "#582f0e", "#283618"];
function spine(b) {
  const [n, t, a, , m] = b;
  let h = n;
  for (const ch of String(t)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const color = SPINE_COLORS[h % SPINE_COLORS.length];
  const height = 205 + (h % 4) * 14;
  const width = 52 + (h % 3) * 7;
  const label = esc(t) + (a ? " — " + esc(a) : "");
  return `<a class="shelf-book" href="${CHANNEL}${m}" target="_blank"
    rel="noopener" title="${label}" aria-label="${label}"
    style="background:linear-gradient(180deg,${color},#111827);
    height:${height}px;width:${width}px"><span>${esc(t)}</span></a>`;
}
function renderShelf() {
  if (!els.shelf) return;
  const books = view.slice(0, shown);
  let html = "";
  for (let i = 0; i < books.length; i += 12) {
    html += '<div class="shelf-row">' +
      books.slice(i, i + 12).map(spine).join("") +
      '</div><div class="shelf-plank" aria-hidden="true"></div>';
  }
  els.shelf.innerHTML = html;
}
/* ---------- مدارونه + شیشه‌يي برج (owner's two models) ----------
   Real books only: cover, number, title, author/language when
   exact. Click opens the book in the channel, like every card.
   No invented summary/category. Books with covers come first so
   both stages look natural; «نور کتابونه وښیه» cycles the batch. */
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let stageBatch = 0;
function stageBooks(count) {
  const pool = view.slice(0, Math.max(shown, count));
  if (!pool.length) return [];
  const withCover = pool.filter((b) => b[5]);
  const rest = pool.filter((b) => !b[5]);
  const ordered = withCover.concat(rest);
  const start = (stageBatch * count) % ordered.length;
  const out = [];
  for (let i = 0; i < Math.min(count, ordered.length); i++)
    out.push(ordered[(start + i) % ordered.length]);
  return out;
}
function coverImg(b, cls) {
  const [n, t, , , , cover] = b;
  return cover
    ? `<img src="covers/${n}.jpg" alt="" loading="lazy" draggable="false"
         onerror="this.outerHTML='<span class=\\'${cls}\\'>${esc(t).replace(/'/g, "")}</span>'">`
    : `<span class="${cls}">${esc(t)}</span>`;
}

/* ۱. مدارونه — books circling the library on two tilted rings */
let orbitNodes = [], orbitRAF = 0, orbitPaused = false, orbitVisible = true;
function renderOrbit() {
  if (!els.orbitSpace) return;
  cancelAnimationFrame(orbitRAF); orbitRAF = 0;
  els.orbitSpace.querySelectorAll(".orbit-node,.stage-empty")
    .forEach((el) => el.remove());
  const books = stageBooks(14);
  if (!books.length) {
    els.orbitSpace.insertAdjacentHTML("beforeend",
      '<p class="stage-empty">کتاب ونه موندل شو</p>');
    return;
  }
  orbitNodes = books.map((b, i) => {
    const [n, t, a, , m] = b;
    const inner = i % 2 === 0;
    const el = document.createElement("a");
    el.className = "orbit-node";
    el.href = CHANNEL + m; el.target = "_blank"; el.rel = "noopener";
    el.title = t + (a ? " — " + a : "");
    el.setAttribute("aria-label", el.title);
    el.innerHTML = `<span class="orbit-cover">${coverImg(b, "orbit-fallback")}</span>
      <span class="orbit-title">${esc(t)}</span>`;
    els.orbitSpace.appendChild(el);
    const perRing = Math.ceil(books.length / 2);
    return { el, inner,
      offset: (Math.floor(i / 2) / perRing) * Math.PI * 2 + (inner ? 0 : 0.45),
      speed: inner ? 0.00016 : -0.00011 };
  });
  const place = (t) => {
    const W = els.orbitSpace.clientWidth || 320;
    for (const nd of orbitNodes) {
      const ang = nd.offset + (REDUCED ? 0 : t * nd.speed);
      const r = W * (nd.inner ? 0.25 : 0.42);
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r * 0.62;
      const depth = (Math.sin(ang) + 1) / 2;      // 0 far, 1 near
      const scale = 0.72 + depth * 0.38;
      nd.el.style.transform =
        `translate(-50%,-50%) translate3d(${x}px,${y}px,0) scale(${scale})`;
      nd.el.style.opacity = String(0.55 + depth * 0.45);
      nd.el.style.zIndex = String(10 + Math.round(depth * 40));
    }
  };
  if (REDUCED) { place(0); return; }
  let last = 0, angle = 0;
  const step = (t) => {
    if (viewMode !== "orbit") { orbitRAF = 0; return; }
    if (!last) last = t;
    if (!orbitPaused && orbitVisible) angle += t - last;
    last = t;
    place(angle);
    orbitRAF = requestAnimationFrame(step);
  };
  orbitRAF = requestAnimationFrame(step);
}
if (els.orbit) {
  els.orbit.addEventListener("pointerenter", () => { orbitPaused = true; });
  els.orbit.addEventListener("pointerleave", () => { orbitPaused = false; });
  els.orbit.addEventListener("focusin", () => { orbitPaused = true; });
  els.orbit.addEventListener("focusout", () => { orbitPaused = false; });
  if ("IntersectionObserver" in window)
    new IntersectionObserver((e) => { orbitVisible = e[0].isIntersecting; })
      .observe(els.orbit);
}
if (els.orbitNext) els.orbitNext.addEventListener("click", () => {
  stageBatch++; renderOrbit();
});

/* ۲. شیشه‌يي برج — glass tower of covers, drag to turn */
let prismAngle = 0, prismVel = 0, prismRAF = 0, prismCount = 0;
let prismDrag = null, prismMoved = 0, prismVisible = true;
function prismRadius() {
  const w = els.prismRing ? els.prismRing.clientWidth : 196;
  return prismCount > 2
    ? Math.round((w / 2) / Math.tan(Math.PI / prismCount)) + 26 : 0;
}
function applyPrism() {
  if (els.prismRing)
    els.prismRing.style.transform = `rotateY(${prismAngle}deg)`;
}
function renderPrism() {
  if (!els.prismRing) return;
  const books = stageBooks(10);
  prismCount = books.length;
  if (!books.length) {
    els.prismRing.innerHTML = "";
    return;
  }
  const tz = prismRadius();
  els.prismRing.innerHTML = books.map((b, i) => {
    const [n, t, a, l, m] = b;
    const meta = [a ? "لیکوال: " + a : "", l ? "ژبه: " + l : ""]
      .filter(Boolean).join(" • ");
    return `<a class="prism-card" href="${CHANNEL}${m}" target="_blank"
      rel="noopener" title="${esc(t)}" aria-label="${esc(t)}"
      style="transform:rotateY(${(360 / books.length) * i}deg) translateZ(${tz}px)">
      ${coverImg(b, "prism-fallback")}
      <span class="prism-glass" aria-hidden="true"></span>
      <span class="prism-info">
        <span class="prism-num">کتاب نمبر ${n}</span>
        <h3 class="prism-title">${esc(t)}</h3>
        ${meta ? `<p class="prism-meta">${esc(meta)}</p>` : ""}
      </span></a>`;
  }).join("");
  applyPrism();
  startPrismLoop();
}
function startPrismLoop() {
  if (prismRAF || REDUCED) return;
  const step = () => {
    if (viewMode !== "prism") { prismRAF = 0; return; }
    if (!prismDrag && prismVisible) {
      prismAngle += prismVel;
      prismVel *= 0.95;
      if (Math.abs(prismVel) < 0.06) prismVel = prismVel < 0 ? -0.06 : 0.06;
      applyPrism();
    }
    prismRAF = requestAnimationFrame(step);
  };
  prismRAF = requestAnimationFrame(step);
}
if (els.prismStage) {
  els.prismStage.addEventListener("pointerdown", (e) => {
    prismDrag = { x: e.clientX, angle: prismAngle, t: performance.now() };
    prismMoved = 0; prismVel = 0;
  });
  window.addEventListener("pointermove", (e) => {
    if (!prismDrag) return;
    const dx = e.clientX - prismDrag.x;
    prismMoved = Math.max(prismMoved, Math.abs(dx));
    prismAngle = prismDrag.angle + dx * 0.32;
    applyPrism();
  });
  window.addEventListener("pointerup", (e) => {
    if (!prismDrag) return;
    const dt = Math.max(1, performance.now() - prismDrag.t);
    prismVel = ((e.clientX - prismDrag.x) * 0.32 / dt) * 16;
    prismVel = Math.max(-2.4, Math.min(2.4, prismVel));
    prismDrag = null;
  });
  /* a drag must not open the book it ends on */
  els.prismStage.addEventListener("click", (e) => {
    if (prismMoved > 8) { e.preventDefault(); e.stopPropagation(); }
    prismMoved = 0;
  }, true);
  if ("IntersectionObserver" in window)
    new IntersectionObserver((e) => { prismVisible = e[0].isIntersecting; })
      .observe(els.prism);
}
function prismStep(dir) {
  if (!prismCount) return;
  prismVel = 0;
  const stepDeg = 360 / prismCount;
  const target = Math.round(prismAngle / stepDeg) * stepDeg + dir * stepDeg;
  const from = prismAngle, t0 = performance.now();
  const anim = (t) => {
    const k = Math.min(1, (t - t0) / 450);
    prismAngle = from + (target - from) * (1 - Math.pow(1 - k, 3));
    applyPrism();
    if (k < 1 && viewMode === "prism") requestAnimationFrame(anim);
  };
  requestAnimationFrame(anim);
}
if (els.prismPrev) els.prismPrev.addEventListener("click", () => prismStep(1));
if (els.prismNext) els.prismNext.addEventListener("click", () => prismStep(-1));
if (els.prismMore) els.prismMore.addEventListener("click", () => {
  stageBatch++; renderPrism();
});
window.addEventListener("resize", () => {
  if (viewMode === "prism") renderPrism();
});

function setViewMode(mode) {
  viewMode = mode;
  els.results.hidden = mode !== "grid";
  if (els.orbit) els.orbit.hidden = mode !== "orbit";
  if (els.prism) els.prism.hidden = mode !== "prism";
  if (els.shelf) els.shelf.hidden = mode !== "shelf";
  const btns = [[els.viewGrid, "grid"], [els.viewOrbit, "orbit"],
    [els.viewPrism, "prism"], [els.viewShelf, "shelf"]];
  for (const [btn, name] of btns) {
    if (!btn) continue;
    btn.classList.toggle("active", mode === name);
    btn.setAttribute("aria-pressed", String(mode === name));
  }
  if (mode === "shelf") renderShelf();
  if (mode === "orbit") renderOrbit();
  if (mode === "prism") renderPrism();
}
for (const [btn, name] of [[els.viewGrid, "grid"], [els.viewOrbit, "orbit"],
    [els.viewPrism, "prism"], [els.viewShelf, "shelf"]]) {
  if (btn) btn.addEventListener("click", () => setViewMode(name));
}

/* Dark/light: default is the approved dark design; light makes
   the whole page light. Choice is remembered on this device. */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  if (els.themeIcon) els.themeIcon.textContent =
    theme === "light" ? "🌙" : "☀️";
  if (els.themeToggle) els.themeToggle.setAttribute(
    "aria-pressed", String(theme === "light"));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content",
    theme === "light" ? "#f7f3e8" : "#0a100d");
}
applyTheme(document.documentElement.getAttribute("data-theme") === "light"
  ? "light" : "dark");
if (els.themeToggle) {
  els.themeToggle.addEventListener("click", () => {
    const next = document.documentElement
      .getAttribute("data-theme") === "light" ? "dark" : "light";
    applyTheme(next);
    try { localStorage.setItem("kitabtoon-theme", next); } catch (e) {}
  });
}

function render(reset) {
  if (reset) { shown = 0; els.results.innerHTML = ""; }
  const slice = view.slice(shown, shown + PAGE);
  els.results.insertAdjacentHTML("beforeend", slice.map(card).join(""));
  shown += slice.length;
  els.more.hidden = shown >= view.length;
  els.notfound.hidden = view.length > 0;
  if (viewMode === "shelf") renderShelf();
  if (viewMode === "orbit") renderOrbit();
  if (viewMode === "prism") renderPrism();
}

function showNewest() {
  stageBatch = 0;
  view = meta.newest;
  els.heading.textContent = "نوي کتابونه";
  clearStatus();
  render(true);
}

function loadShards() {
  if (allBooks) return Promise.resolve(allBooks);
  if (loadingShards) return loadingShards;
  showBookLoader();
  showLoader();
  loadingShards = Promise.all(meta.shards.map((name) =>
    fetch("data/" + name).then((r) => {
      if (!r.ok) throw new Error(name + " " + r.status);
      return r.json();
    })
  )).then((parts) => {
    allBooks = [];
    for (const part of parts) {
      for (const b of part) {
        b._t = norm(b[1]);
        b._a = norm(b[2]);
        allBooks.push(b);
      }
    }
    return allBooks;
  }).then((books) => { hideLoader(); return books; })
  .catch((err) => {
    hideLoader();
    loadingShards = null;
    els.status.removeAttribute("aria-label");
    els.status.textContent = "کتابونه بار نه شول، بیا هڅه وکړه.";
    throw err;
  });
  return loadingShards;
}

function score(b, q, tokens) {
  let s = 0;
  if (b._t === q) s = 100;
  else if (b._t.startsWith(q)) s = 80;
  else if (tokens.every((tk) => b._t.includes(tk))) s = 60;
  else if (b._t.includes(q)) s = 50;
  if (b._a) {
    if (b._a === q) s = Math.max(s, 45);
    else if (tokens.every((tk) => b._a.includes(tk))) s = Math.max(s, 40);
    else if (b._a.includes(q)) s = Math.max(s, 30);
  }
  return s;
}

async function search(raw) {
  const q = norm(raw);
  if (!q) { showNewest(); return; }
  showLoader();
  try {
  const books = await loadShards();
  await nextFrame(); // let the loader paint before the scan
  if (norm(els.q.value) !== q) return; // stale keystroke
  const tokens = raw.trim().split(/\s+/).map(norm).filter(Boolean);
  const hits = [];
  for (const b of books) {
    const s = score(b, q, tokens.length ? tokens : [q]);
    if (s > 0) hits.push([s, b]);
  }
  hits.sort((x, y) => y[0] - x[0] || y[1][0] - x[1][0]);
  stageBatch = 0;
  view = hits.map((h) => h[1]);
  els.heading.textContent = "د پلټنې پایلې";
  els.status.removeAttribute("aria-label");
  els.status.textContent = view.length
    ? view.length.toLocaleString("en") + " کتابونه وموندل شول"
    : "";
  render(true);
  } finally { hideLoader(); }
}

let timer = null;
els.q.addEventListener("input", () => {
  els.clear.hidden = !els.q.value;
  clearTimeout(timer);
  timer = setTimeout(() => search(els.q.value), 150);
});
els.clear.addEventListener("click", () => {
  els.q.value = "";
  els.clear.hidden = true;
  showNewest();
  els.q.focus();
});
els.more.addEventListener("click", async () => {
  showLoader();
  await nextFrame();
  render(false);
  hideLoader();
});

fetch("data/meta.json")
  .then((r) => r.json())
  .then((m) => {
    meta = m;
    els.updated.textContent = "وروستی تازه کول: " + m.updated;
    setBooksCount(m.count);
    setInterval(refreshCount, 5 * 60 * 1000);
    showNewest();
  })
  .catch(() => {
    els.status.removeAttribute("aria-label");
    els.status.textContent = "کتابونه بار نه شول، بیا هڅه وکړه.";
  });

/* ---------- live clock + calendar (English, clock large on top) ---------- */
(function clockCalendar() {
  const timeEl = $("clock-time");
  if (!timeEl) return;
  const TZ = "Asia/Kabul";
  const SOLAR_MONTHS = ["Wray", "Ghwai", "Ghbargolai", "Changaash",
    "Zmarai", "Wazhai", "Tala", "Laram", "Lindai", "Marghumi",
    "Salwagha", "Kab"];
  const parts = (date, locale, opts) => {
    const out = {};
    for (const p of new Intl.DateTimeFormat(locale,
      Object.assign({ timeZone: TZ }, opts)).formatToParts(date)) {
      out[p.type] = p.value;
    }
    return out;
  };
  function tick() {
    const now = new Date();
    const g = parts(now, "en-GB", { year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
      hourCycle: "h23" });
    const h = +g.hour % 24, m = +g.minute, s = +g.second;
    const pad = (n) => String(n).padStart(2, "0");
    const h12 = h % 12 || 12;
    const period = h < 12 ? "AM" : "PM";
    const weekday = new Intl.DateTimeFormat("en",
      { timeZone: TZ, weekday: "long" }).format(now);
    /* big HH:MM, with the day in the small space above the small seconds/PM */
    timeEl.innerHTML = '<span class="clock-big">' + h12 + ":" + pad(m) + "</span>" +
      '<span class="clock-side">' +
      '<span class="clock-weekday">' + weekday + "</span>" +
      '<span class="clock-secperiod">' +
      '<span class="clock-sec">:' + pad(s) + "</span> " +
      '<span class="clock-period">' + period + "</span></span></span>";
    $("hand-h").style.transform = `rotate(${(h % 12) * 30 + m * 0.5}deg)`;
    $("hand-m").style.transform = `rotate(${m * 6 + s * 0.1}deg)`;
    $("hand-s").style.transform = `rotate(${s * 6}deg)`;
    const p = parts(now, "en-u-ca-persian",
      { day: "numeric", month: "numeric", year: "numeric" });
    const hijri = parts(now, "en-u-ca-islamic",
      { day: "numeric", month: "long", year: "numeric" });
    const gregMonth = new Intl.DateTimeFormat("en",
      { timeZone: TZ, month: "long" }).format(now);
    /* dates in order below the clock: Solar, Hijri, Gregorian */
    $("clock-shamsi").textContent =
      p.day + " " + SOLAR_MONTHS[+p.month - 1] + " " + p.year + " Solar";
    $("clock-hijri").textContent =
      hijri.day + " " + hijri.month + " " + hijri.year + " Hijri";
    $("clock-greg").textContent =
      g.day + " " + gregMonth + " " + g.year;
  }
  tick();
  setInterval(tick, 1000);
})();
