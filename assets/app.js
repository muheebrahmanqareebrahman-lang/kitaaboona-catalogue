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
  themeToggle: $("theme-toggle"), themeIcon: $("theme-icon"),
};

let meta = null;
let allBooks = null;      // null until shards loaded
let loadingShards = null; // in-flight promise
let view = [];            // current result list
let shown = 0;
let viewMode = "grid";    // "grid" (default) or "shelf" (3D المارۍ)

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
function setViewMode(mode) {
  viewMode = mode;
  const shelf = mode === "shelf";
  els.results.hidden = shelf;
  if (els.shelf) els.shelf.hidden = !shelf;
  els.viewGrid.classList.toggle("active", !shelf);
  els.viewShelf.classList.toggle("active", shelf);
  els.viewGrid.setAttribute("aria-pressed", String(!shelf));
  els.viewShelf.setAttribute("aria-pressed", String(shelf));
  if (shelf) renderShelf();
}
if (els.viewGrid && els.viewShelf) {
  els.viewGrid.addEventListener("click", () => setViewMode("grid"));
  els.viewShelf.addEventListener("click", () => setViewMode("shelf"));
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
}

function showNewest() {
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
