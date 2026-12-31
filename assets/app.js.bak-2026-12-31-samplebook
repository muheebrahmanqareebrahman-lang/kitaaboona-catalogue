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
};

let meta = null;
let allBooks = null;      // null until shards loaded
let loadingShards = null; // in-flight promise
let view = [];            // current result list
let shown = 0;

/* Loading: an open book, pages flipping over one by one (no text). */
const BOOK_LOADER =
  '<span class="book-loader" aria-hidden="true"><svg viewBox="0 0 240 120" width="200" height="100" role="presentation" fill="none" stroke="#b9ec9b" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 78 H102"/><path d="M138 78 H218"/><path d="M36 66 H102"/><path d="M138 66 H204"/><path d="M102 78 V94 Q102 104 112 104 H128 Q138 104 138 94 V78"/><line class="flip-page p1" x1="120" y1="76" x2="202" y2="76"/><line class="flip-page p2" x1="120" y1="76" x2="202" y2="76"/><line class="flip-page p3" x1="120" y1="76" x2="202" y2="76"/></svg></span>';
function showBookLoader() {
  els.status.setAttribute("aria-label", "کتابونه بارېږي");
  els.status.innerHTML = BOOK_LOADER;
}
function clearStatus() {
  els.status.removeAttribute("aria-label");
  els.status.textContent = "";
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
    ? `<img class="cover" loading="lazy" src="covers/${n}.jpg" alt="">`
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

function render(reset) {
  if (reset) { shown = 0; els.results.innerHTML = ""; }
  const slice = view.slice(shown, shown + PAGE);
  els.results.insertAdjacentHTML("beforeend", slice.map(card).join(""));
  shown += slice.length;
  els.more.hidden = shown >= view.length;
  els.notfound.hidden = view.length > 0;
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
  }).catch((err) => {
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
  const books = await loadShards();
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
els.more.addEventListener("click", () => render(false));

fetch("data/meta.json")
  .then((r) => r.json())
  .then((m) => {
    meta = m;
    els.updated.textContent = "وروستی تازه کول: " + m.updated;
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
