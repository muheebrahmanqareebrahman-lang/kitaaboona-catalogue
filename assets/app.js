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
  return `<article class="card">
    <a href="${CHANNEL}${m}" target="_blank" rel="noopener">${coverHtml}</a>
    <div class="card-body">
      <span class="book-num">کتاب نمبر ${n}</span>
      <h3 class="book-title">${esc(t)}</h3>
      ${(a || l) ? `<div class="book-meta">
        ${a ? `<p class="book-author">لیکوال: ${esc(a)}</p>` : ""}
        ${l ? `<p class="book-language">ژبه: ${esc(l)}</p>` : ""}
      </div>` : ""}
      <a class="card-link" href="${CHANNEL}${m}" target="_blank" rel="noopener">په چینل کې یې وګوره ←</a>
    </div>
  </article>`;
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
  els.status.textContent = "";
  render(true);
}

function loadShards() {
  if (allBooks) return Promise.resolve(allBooks);
  if (loadingShards) return loadingShards;
  els.status.textContent = "کتابونه بارېږي…";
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
    els.status.textContent = "کتابونه بار نه شول، بیا هڅه وکړه.";
  });

/* ---------- live Kabul clock + Shamsi calendar ---------- */
(function clockCalendar() {
  const timeEl = $("clock-time");
  if (!timeEl) return;
  const TZ = "Asia/Kabul";
  const faDigits = (s) => String(s).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const parts = (date, locale, opts) => {
    const out = {};
    for (const p of new Intl.DateTimeFormat(locale,
      Object.assign({ timeZone: TZ }, opts)).formatToParts(date)) {
      out[p.type] = p.value;
    }
    return out;
  };
  const persian = (date) => parts(date, "fa-AF-u-ca-persian-nu-latn",
    { day: "numeric", month: "numeric", year: "numeric" });
  let renderedDay = "";

  function renderCalendar(kabulDate, p) {
    const key = p.year + "-" + p.month + "-" + p.day;
    if (key === renderedDay) return;
    renderedDay = key;
    const day = +p.day, month = +p.month;
    const first = new Date(kabulDate.getTime() - (day - 1) * 86400000);
    let days = 0;
    while (days < 31) {
      const q = persian(new Date(first.getTime() + days * 86400000));
      if (+q.month !== month) break;
      days++;
    }
    $("cal-title").textContent = new Intl.DateTimeFormat(
      "ps-AF-u-ca-persian", { timeZone: TZ, month: "long", year: "numeric" })
      .format(kabulDate).replace(/^AP\s*/, "");
    const dows = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
    let html = dows.map((d) => `<span class="cal-dow">${d}</span>`).join("");
    const offset = (first.getUTCDay() + 1) % 7; // week starts Saturday
    for (let i = 0; i < offset; i++) html += '<span class="cal-empty"></span>';
    for (let d = 1; d <= days; d++) {
      const wd = new Date(first.getTime() + (d - 1) * 86400000).getUTCDay();
      html += `<span class="cal-day${d === day ? " today" : ""}` +
        `${wd === 5 ? " friday" : ""}">${faDigits(d)}</span>`;
    }
    $("cal-grid").innerHTML = html;
  }

  function tick() {
    const now = new Date();
    const g = parts(now, "en-GB-u-nu-latn", { year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
      hourCycle: "h23" });
    const kabulDate = new Date(Date.UTC(+g.year, +g.month - 1, +g.day));
    const h = +g.hour % 24, m = +g.minute, s = +g.second;
    const pad = (n) => String(n).padStart(2, "0");
    timeEl.textContent = faDigits(pad(h) + ":" + pad(m) + ":" + pad(s));
    $("hand-h").style.transform = `rotate(${(h % 12) * 30 + m * 0.5}deg)`;
    $("hand-m").style.transform = `rotate(${m * 6 + s * 0.1}deg)`;
    $("hand-s").style.transform = `rotate(${s * 6}deg)`;
    const p = persian(now);
    $("clock-weekday").textContent = new Intl.DateTimeFormat("ps-AF",
      { timeZone: TZ, weekday: "long" }).format(now);
    const monthName = (cal) => new Intl.DateTimeFormat(
      "ps-AF-u-ca-" + cal, { timeZone: TZ, month: "long" }).format(now);
    const hijri = parts(now, "fa-AF-u-ca-islamic-nu-latn",
      { day: "numeric", year: "numeric" });
    $("clock-shamsi").textContent = faDigits(p.day) + " " +
      monthName("persian") + " " + faDigits(p.year) + " لمریز";
    $("clock-hijri").textContent = faDigits(hijri.day) + " " +
      monthName("islamic") + " " + faDigits(hijri.year) + " قمري";
    $("clock-greg").textContent = faDigits(g.day) + " / " +
      faDigits(g.month) + " / " + faDigits(g.year) + " میلادي";
    renderCalendar(kabulDate, p);
  }
  tick();
  setInterval(tick, 1000);
})();
