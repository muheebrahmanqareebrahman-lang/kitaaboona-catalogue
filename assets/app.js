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

/* Language filter (only reliable languages are in the data). */
const langSel = document.createElement("select");
langSel.id = "lang-filter";
langSel.className = "lang-filter";
langSel.setAttribute("aria-label", "ژبه وټاکه");
langSel.innerHTML = `<option value="">ټولې ژبې</option>` +
  ["پښتو", "دري", "فارسي", "عربي", "انګلیسي", "اردو", "کوردي"]
    .map((l) => `<option value="${l}">${l}</option>`).join("");
document.querySelector(".searchbox")
  .insertAdjacentElement("afterend", langSel);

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

function langOk(b) {
  return !langSel.value || (b[3] && b[3].includes(langSel.value));
}

async function showNewest() {
  if (!langSel.value) {
    view = meta.newest;
    els.heading.textContent = "نوي کتابونه";
    els.status.textContent = "";
    render(true);
    return;
  }
  const books = await loadShards();
  view = books.filter(langOk).slice().reverse();
  els.heading.textContent = "کتابونه په ژبه: " + langSel.value;
  els.status.textContent =
    view.length.toLocaleString("en") + " کتابونه";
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
    if (!langOk(b)) continue;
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
langSel.addEventListener("change", () => search(els.q.value));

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
