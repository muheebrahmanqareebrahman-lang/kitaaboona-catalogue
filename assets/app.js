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
  '<span class="book-loader" aria-hidden="true"><svg viewBox="0 0 240 128" width="230" height="123" role="presentation"><defs><linearGradient id="blkR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fdf6e0"/><stop offset="1" stop-color="#d9c69c"/></linearGradient><linearGradient id="blkL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7edd2"/><stop offset="1" stop-color="#cdb586"/></linearGradient><radialGradient id="shd" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#000" stop-opacity="0.45"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs><ellipse cx="120" cy="116" rx="108" ry="9" fill="url(#shd)"/><path d="M14 108 L120 112 L226 108 L228 114 L120 118 L12 114 Z" fill="#0b3d2e"/><path d="M119.0 108 L20.0 84 L16.0 106 Z" fill="url(#blkL)"/><path d="M118.0 108.0 Q62 91.0 20.0 84.0" fill="none" stroke="rgb(226,204,154)" stroke-width="1.1"/><path d="M117.3 107.8 Q62 92.6 19.4 85.6" fill="none" stroke="rgb(223,201,151)" stroke-width="1.1"/><path d="M116.6 107.6 Q62 94.1 18.8 87.1" fill="none" stroke="rgb(220,198,148)" stroke-width="1.1"/><path d="M115.9 107.4 Q62 95.7 18.2 88.7" fill="none" stroke="rgb(217,195,145)" stroke-width="1.1"/><path d="M115.1 107.1 Q62 97.3 17.6 90.3" fill="none" stroke="rgb(213,191,141)" stroke-width="1.1"/><path d="M114.4 106.9 Q62 98.9 17.2 91.9" fill="none" stroke="rgb(210,188,138)" stroke-width="1.1"/><path d="M113.7 106.7 Q62 100.4 16.8 93.4" fill="none" stroke="rgb(207,185,135)" stroke-width="1.1"/><path d="M113.0 106.5 Q62 102.0 16.4 95.0" fill="none" stroke="rgb(203,181,131)" stroke-width="1.1"/><path d="M112.3 106.3 Q62 103.6 16.2 96.6" fill="none" stroke="rgb(200,178,128)" stroke-width="1.1"/><path d="M111.6 106.1 Q62 105.1 16.0 98.1" fill="none" stroke="rgb(197,175,125)" stroke-width="1.1"/><path d="M110.9 105.9 Q62 106.7 16.0 99.7" fill="none" stroke="rgb(194,172,122)" stroke-width="1.1"/><path d="M110.1 105.6 Q62 108.3 16.0 101.3" fill="none" stroke="rgb(190,168,118)" stroke-width="1.1"/><path d="M109.4 105.4 Q62 109.9 16.2 102.9" fill="none" stroke="rgb(187,165,115)" stroke-width="1.1"/><path d="M108.7 105.2 Q62 111.4 16.4 104.4" fill="none" stroke="rgb(184,162,112)" stroke-width="1.1"/><path d="M108.0 105.0 Q62 113.0 16.8 106.0" fill="none" stroke="rgb(180,158,108)" stroke-width="1.1"/><path d="M121.0 108 L220.0 84 L224.0 106 Z" fill="url(#blkR)"/><path d="M122.0 108.0 Q178 91.0 220.0 84.0" fill="none" stroke="rgb(226,204,154)" stroke-width="1.1"/><path d="M122.7 107.8 Q178 92.6 220.6 85.6" fill="none" stroke="rgb(223,201,151)" stroke-width="1.1"/><path d="M123.4 107.6 Q178 94.1 221.2 87.1" fill="none" stroke="rgb(220,198,148)" stroke-width="1.1"/><path d="M124.1 107.4 Q178 95.7 221.8 88.7" fill="none" stroke="rgb(217,195,145)" stroke-width="1.1"/><path d="M124.9 107.1 Q178 97.3 222.4 90.3" fill="none" stroke="rgb(213,191,141)" stroke-width="1.1"/><path d="M125.6 106.9 Q178 98.9 222.8 91.9" fill="none" stroke="rgb(210,188,138)" stroke-width="1.1"/><path d="M126.3 106.7 Q178 100.4 223.2 93.4" fill="none" stroke="rgb(207,185,135)" stroke-width="1.1"/><path d="M127.0 106.5 Q178 102.0 223.6 95.0" fill="none" stroke="rgb(203,181,131)" stroke-width="1.1"/><path d="M127.7 106.3 Q178 103.6 223.8 96.6" fill="none" stroke="rgb(200,178,128)" stroke-width="1.1"/><path d="M128.4 106.1 Q178 105.1 224.0 98.1" fill="none" stroke="rgb(197,175,125)" stroke-width="1.1"/><path d="M129.1 105.9 Q178 106.7 224.0 99.7" fill="none" stroke="rgb(194,172,122)" stroke-width="1.1"/><path d="M129.9 105.6 Q178 108.3 224.0 101.3" fill="none" stroke="rgb(190,168,118)" stroke-width="1.1"/><path d="M130.6 105.4 Q178 109.9 223.8 102.9" fill="none" stroke="rgb(187,165,115)" stroke-width="1.1"/><path d="M131.3 105.2 Q178 111.4 223.6 104.4" fill="none" stroke="rgb(184,162,112)" stroke-width="1.1"/><path d="M132.0 105.0 Q178 113.0 223.2 106.0" fill="none" stroke="rgb(180,158,108)" stroke-width="1.1"/><path class="flip-page" d="M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z" fill="#fffdf4" stroke="#d9c9a2" stroke-width="0.7" stroke-linejoin="round"><animate attributeName="d" dur="2.7s" begin="-0s" repeatCount="indefinite" calcMode="linear" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="M120.0 110.0 L136.3 108.9 L152.6 107.8 L168.9 106.8 L185.2 105.9 L201.5 105.1 L217.8 104.4 L199.5 96.0 L186.9 87.3 L178.9 79.7 L169.1 80.1 L159.3 80.5 L149.5 81.1 L139.6 81.7 L129.8 82.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.3 108.7 L152.6 107.4 L168.9 106.2 L185.2 105.2 L201.5 104.2 L217.8 103.4 L199.4 95.2 L186.9 86.6 L178.9 79.0 L169.1 79.5 L159.2 80.1 L149.4 80.7 L139.6 81.4 L129.8 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.2 108.1 L152.4 106.2 L168.7 104.5 L184.9 103.0 L201.2 101.6 L217.5 100.4 L199.2 92.7 L186.7 84.5 L178.7 77.2 L168.9 77.9 L159.1 78.8 L149.3 79.7 L139.5 80.7 L129.8 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.1 107.1 L152.2 104.3 L168.3 101.7 L184.4 99.3 L200.6 97.2 L216.9 95.4 L198.7 88.7 L186.3 81.1 L178.4 74.2 L168.6 75.3 L158.8 76.6 L149.1 78.0 L139.4 79.5 L129.7 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.8 105.7 L151.6 101.6 L167.4 97.8 L183.4 94.3 L199.5 91.2 L215.6 88.6 L197.6 83.2 L185.4 76.5 L177.6 70.1 L167.9 71.7 L158.2 73.6 L148.6 75.6 L139.0 77.9 L129.5 80.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.2 104.0 L150.5 98.3 L166.0 93.0 L181.6 88.2 L197.3 83.9 L213.2 80.1 L195.7 76.3 L183.8 70.7 L176.2 65.0 L166.6 67.3 L157.1 69.9 L147.7 72.8 L138.4 76.0 L129.2 79.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L134.3 102.1 L148.8 94.6 L163.6 87.6 L178.6 81.2 L193.9 75.4 L209.4 70.3 L192.6 68.3 L181.1 64.0 L173.8 59.1 L164.5 62.1 L155.3 65.6 L146.2 69.5 L137.4 73.7 L128.6 78.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L133.0 100.1 L146.3 90.7 L160.0 81.8 L174.2 73.6 L188.7 66.2 L203.7 59.6 L188.0 59.6 L177.2 56.6 L170.4 52.7 L161.4 56.6 L152.6 61.1 L144.1 66.0 L135.9 71.4 L127.8 77.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L131.3 98.2 L143.0 86.8 L155.2 76.0 L168.1 65.9 L181.6 56.7 L195.7 48.5 L181.5 50.6 L171.8 49.0 L165.6 45.9 L157.1 50.9 L149.0 56.4 L141.2 62.5 L133.8 69.0 L126.8 75.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L129.0 96.4 L138.6 83.2 L149.0 70.6 L160.2 58.6 L172.2 47.6 L185.1 37.6 L172.9 41.7 L164.5 41.6 L159.2 39.4 L151.5 45.4 L144.2 52.1 L137.5 59.2 L131.2 66.8 L125.4 74.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L126.4 95.0 L133.5 80.2 L141.5 66.0 L150.5 52.4 L160.6 39.6 L171.9 27.8 L162.2 33.7 L155.5 34.8 L151.3 33.5 L144.5 40.6 L138.4 48.3 L132.9 56.5 L128.1 65.1 L123.8 73.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L123.4 94.0 L127.6 78.2 L132.8 62.8 L139.3 47.8 L147.0 33.4 L156.1 19.8 L149.3 27.3 L144.7 29.4 L141.7 28.7 L136.3 36.8 L131.6 45.5 L127.7 54.5 L124.6 63.9 L122.0 73.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L117.0 93.9 L114.9 77.7 L113.8 61.4 L114.0 45.1 L115.7 28.9 L118.9 12.9 L119.1 21.6 L119.3 24.7 L119.3 24.5 L117.4 34.1 L116.4 43.9 L116.3 53.8 L116.9 63.6 L118.2 73.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L114.0 94.8 L108.7 79.3 L104.5 63.6 L101.4 47.5 L99.6 31.3 L99.3 15.0 L103.2 23.4 L105.9 26.1 L107.6 25.8 L107.7 35.6 L108.8 45.4 L110.6 55.0 L113.2 64.5 L116.4 73.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L111.3 96.2 L103.2 82.0 L95.9 67.4 L89.6 52.3 L84.5 36.8 L80.6 20.9 L88.0 28.2 L93.1 30.2 L96.3 29.3 L98.6 38.9 L101.7 48.3 L105.5 57.3 L109.9 66.1 L114.8 74.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L109.0 97.9 L98.4 85.5 L88.5 72.5 L79.4 59.0 L71.1 44.9 L63.9 30.2 L74.4 35.7 L81.6 36.5 L86.2 34.9 L90.6 43.8 L95.5 52.3 L101.0 60.4 L107.0 68.2 L113.4 75.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L107.2 99.9 L94.6 89.4 L82.5 78.4 L71.0 66.9 L60.1 54.7 L50.0 41.9 L63.2 45.2 L72.1 44.5 L77.8 42.0 L83.9 49.7 L90.5 57.0 L97.4 64.0 L104.7 70.6 L112.3 76.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L105.8 101.9 L91.8 93.5 L78.1 84.6 L64.7 75.2 L51.8 65.3 L39.4 54.7 L54.5 55.6 L64.8 53.3 L71.4 49.7 L78.9 56.1 L86.7 62.1 L94.7 67.7 L103.0 73.1 L111.4 78.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.9 103.9 L89.8 97.4 L75.0 90.6 L60.4 83.4 L46.0 75.7 L31.9 67.4 L48.4 66.0 L59.7 62.0 L66.9 57.4 L75.4 62.3 L84.1 67.0 L92.9 71.3 L101.8 75.4 L110.9 79.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.3 105.6 L88.6 100.9 L73.0 96.0 L57.6 90.7 L42.3 85.1 L27.1 79.1 L44.5 75.4 L56.4 69.9 L64.0 64.4 L73.2 68.0 L82.4 71.4 L91.7 74.6 L101.1 77.5 L110.5 80.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.0 107.0 L87.9 103.8 L71.9 100.4 L56.0 96.8 L40.2 92.9 L24.4 88.8 L42.3 83.3 L54.6 76.6 L62.4 70.2 L71.9 72.7 L81.5 75.0 L91.1 77.2 L100.7 79.3 L110.3 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.8 108.0 L87.6 105.9 L71.4 103.7 L55.3 101.3 L39.1 98.7 L23.0 96.0 L41.2 89.2 L53.7 81.5 L61.6 74.5 L71.3 76.2 L81.0 77.7 L90.7 79.2 L100.5 80.5 L110.2 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.6 L87.5 107.2 L71.2 105.7 L54.9 104.0 L38.7 102.3 L22.5 100.4 L40.8 92.7 L53.3 84.5 L61.3 77.2 L71.0 78.3 L80.8 79.4 L90.6 80.4 L100.4 81.3 L110.2 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.8 L87.4 107.6 L71.1 106.3 L54.9 105.0 L38.6 103.5 L22.3 101.9 L40.7 94.0 L53.2 85.5 L61.2 78.1 L71.0 79.1 L80.8 80.0 L90.6 80.8 L100.4 81.6 L110.2 82.3 L120.0 83.0 L120.0 95.2 Z"/><animate attributeName="fill" dur="2.7s" begin="-0s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="rgb(255,248,231);rgb(255,248,231);rgb(255,248,231);rgb(255,248,232);rgb(255,249,234);rgb(255,249,236);rgb(255,250,238);rgb(255,250,240);rgb(255,251,243);rgb(255,252,245);rgb(255,253,248);rgb(255,254,251);rgb(255,255,255);rgb(253,252,249);rgb(251,249,243);rgb(249,246,237);rgb(248,244,232);rgb(246,242,227);rgb(245,240,222);rgb(244,238,218);rgb(243,236,215);rgb(242,235,212);rgb(242,234,210);rgb(241,234,209);rgb(241,233,209)"/><animate attributeName="opacity" dur="2.7s" begin="-0s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="0;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;0"/></path><path class="flip-page" d="M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z" fill="#fffdf4" stroke="#d9c9a2" stroke-width="0.7" stroke-linejoin="round"><animate attributeName="d" dur="2.7s" begin="-0.9s" repeatCount="indefinite" calcMode="linear" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="M120.0 110.0 L136.3 108.9 L152.6 107.8 L168.9 106.8 L185.2 105.9 L201.5 105.1 L217.8 104.4 L199.5 96.0 L186.9 87.3 L178.9 79.7 L169.1 80.1 L159.3 80.5 L149.5 81.1 L139.6 81.7 L129.8 82.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.3 108.7 L152.6 107.4 L168.9 106.2 L185.2 105.2 L201.5 104.2 L217.8 103.4 L199.4 95.2 L186.9 86.6 L178.9 79.0 L169.1 79.5 L159.2 80.1 L149.4 80.7 L139.6 81.4 L129.8 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.2 108.1 L152.4 106.2 L168.7 104.5 L184.9 103.0 L201.2 101.6 L217.5 100.4 L199.2 92.7 L186.7 84.5 L178.7 77.2 L168.9 77.9 L159.1 78.8 L149.3 79.7 L139.5 80.7 L129.8 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.1 107.1 L152.2 104.3 L168.3 101.7 L184.4 99.3 L200.6 97.2 L216.9 95.4 L198.7 88.7 L186.3 81.1 L178.4 74.2 L168.6 75.3 L158.8 76.6 L149.1 78.0 L139.4 79.5 L129.7 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.8 105.7 L151.6 101.6 L167.4 97.8 L183.4 94.3 L199.5 91.2 L215.6 88.6 L197.6 83.2 L185.4 76.5 L177.6 70.1 L167.9 71.7 L158.2 73.6 L148.6 75.6 L139.0 77.9 L129.5 80.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.2 104.0 L150.5 98.3 L166.0 93.0 L181.6 88.2 L197.3 83.9 L213.2 80.1 L195.7 76.3 L183.8 70.7 L176.2 65.0 L166.6 67.3 L157.1 69.9 L147.7 72.8 L138.4 76.0 L129.2 79.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L134.3 102.1 L148.8 94.6 L163.6 87.6 L178.6 81.2 L193.9 75.4 L209.4 70.3 L192.6 68.3 L181.1 64.0 L173.8 59.1 L164.5 62.1 L155.3 65.6 L146.2 69.5 L137.4 73.7 L128.6 78.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L133.0 100.1 L146.3 90.7 L160.0 81.8 L174.2 73.6 L188.7 66.2 L203.7 59.6 L188.0 59.6 L177.2 56.6 L170.4 52.7 L161.4 56.6 L152.6 61.1 L144.1 66.0 L135.9 71.4 L127.8 77.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L131.3 98.2 L143.0 86.8 L155.2 76.0 L168.1 65.9 L181.6 56.7 L195.7 48.5 L181.5 50.6 L171.8 49.0 L165.6 45.9 L157.1 50.9 L149.0 56.4 L141.2 62.5 L133.8 69.0 L126.8 75.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L129.0 96.4 L138.6 83.2 L149.0 70.6 L160.2 58.6 L172.2 47.6 L185.1 37.6 L172.9 41.7 L164.5 41.6 L159.2 39.4 L151.5 45.4 L144.2 52.1 L137.5 59.2 L131.2 66.8 L125.4 74.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L126.4 95.0 L133.5 80.2 L141.5 66.0 L150.5 52.4 L160.6 39.6 L171.9 27.8 L162.2 33.7 L155.5 34.8 L151.3 33.5 L144.5 40.6 L138.4 48.3 L132.9 56.5 L128.1 65.1 L123.8 73.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L123.4 94.0 L127.6 78.2 L132.8 62.8 L139.3 47.8 L147.0 33.4 L156.1 19.8 L149.3 27.3 L144.7 29.4 L141.7 28.7 L136.3 36.8 L131.6 45.5 L127.7 54.5 L124.6 63.9 L122.0 73.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L117.0 93.9 L114.9 77.7 L113.8 61.4 L114.0 45.1 L115.7 28.9 L118.9 12.9 L119.1 21.6 L119.3 24.7 L119.3 24.5 L117.4 34.1 L116.4 43.9 L116.3 53.8 L116.9 63.6 L118.2 73.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L114.0 94.8 L108.7 79.3 L104.5 63.6 L101.4 47.5 L99.6 31.3 L99.3 15.0 L103.2 23.4 L105.9 26.1 L107.6 25.8 L107.7 35.6 L108.8 45.4 L110.6 55.0 L113.2 64.5 L116.4 73.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L111.3 96.2 L103.2 82.0 L95.9 67.4 L89.6 52.3 L84.5 36.8 L80.6 20.9 L88.0 28.2 L93.1 30.2 L96.3 29.3 L98.6 38.9 L101.7 48.3 L105.5 57.3 L109.9 66.1 L114.8 74.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L109.0 97.9 L98.4 85.5 L88.5 72.5 L79.4 59.0 L71.1 44.9 L63.9 30.2 L74.4 35.7 L81.6 36.5 L86.2 34.9 L90.6 43.8 L95.5 52.3 L101.0 60.4 L107.0 68.2 L113.4 75.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L107.2 99.9 L94.6 89.4 L82.5 78.4 L71.0 66.9 L60.1 54.7 L50.0 41.9 L63.2 45.2 L72.1 44.5 L77.8 42.0 L83.9 49.7 L90.5 57.0 L97.4 64.0 L104.7 70.6 L112.3 76.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L105.8 101.9 L91.8 93.5 L78.1 84.6 L64.7 75.2 L51.8 65.3 L39.4 54.7 L54.5 55.6 L64.8 53.3 L71.4 49.7 L78.9 56.1 L86.7 62.1 L94.7 67.7 L103.0 73.1 L111.4 78.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.9 103.9 L89.8 97.4 L75.0 90.6 L60.4 83.4 L46.0 75.7 L31.9 67.4 L48.4 66.0 L59.7 62.0 L66.9 57.4 L75.4 62.3 L84.1 67.0 L92.9 71.3 L101.8 75.4 L110.9 79.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.3 105.6 L88.6 100.9 L73.0 96.0 L57.6 90.7 L42.3 85.1 L27.1 79.1 L44.5 75.4 L56.4 69.9 L64.0 64.4 L73.2 68.0 L82.4 71.4 L91.7 74.6 L101.1 77.5 L110.5 80.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.0 107.0 L87.9 103.8 L71.9 100.4 L56.0 96.8 L40.2 92.9 L24.4 88.8 L42.3 83.3 L54.6 76.6 L62.4 70.2 L71.9 72.7 L81.5 75.0 L91.1 77.2 L100.7 79.3 L110.3 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.8 108.0 L87.6 105.9 L71.4 103.7 L55.3 101.3 L39.1 98.7 L23.0 96.0 L41.2 89.2 L53.7 81.5 L61.6 74.5 L71.3 76.2 L81.0 77.7 L90.7 79.2 L100.5 80.5 L110.2 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.6 L87.5 107.2 L71.2 105.7 L54.9 104.0 L38.7 102.3 L22.5 100.4 L40.8 92.7 L53.3 84.5 L61.3 77.2 L71.0 78.3 L80.8 79.4 L90.6 80.4 L100.4 81.3 L110.2 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.8 L87.4 107.6 L71.1 106.3 L54.9 105.0 L38.6 103.5 L22.3 101.9 L40.7 94.0 L53.2 85.5 L61.2 78.1 L71.0 79.1 L80.8 80.0 L90.6 80.8 L100.4 81.6 L110.2 82.3 L120.0 83.0 L120.0 95.2 Z"/><animate attributeName="fill" dur="2.7s" begin="-0.9s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="rgb(255,248,231);rgb(255,248,231);rgb(255,248,231);rgb(255,248,232);rgb(255,249,234);rgb(255,249,236);rgb(255,250,238);rgb(255,250,240);rgb(255,251,243);rgb(255,252,245);rgb(255,253,248);rgb(255,254,251);rgb(255,255,255);rgb(253,252,249);rgb(251,249,243);rgb(249,246,237);rgb(248,244,232);rgb(246,242,227);rgb(245,240,222);rgb(244,238,218);rgb(243,236,215);rgb(242,235,212);rgb(242,234,210);rgb(241,234,209);rgb(241,233,209)"/><animate attributeName="opacity" dur="2.7s" begin="-0.9s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="0;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;0"/></path><path class="flip-page" d="M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z" fill="#fffdf4" stroke="#d9c9a2" stroke-width="0.7" stroke-linejoin="round"><animate attributeName="d" dur="2.7s" begin="-1.8s" repeatCount="indefinite" calcMode="linear" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="M120.0 110.0 L136.3 108.9 L152.6 107.8 L168.9 106.8 L185.2 105.9 L201.5 105.1 L217.8 104.4 L199.5 96.0 L186.9 87.3 L178.9 79.7 L169.1 80.1 L159.3 80.5 L149.5 81.1 L139.6 81.7 L129.8 82.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.3 108.7 L152.6 107.4 L168.9 106.2 L185.2 105.2 L201.5 104.2 L217.8 103.4 L199.4 95.2 L186.9 86.6 L178.9 79.0 L169.1 79.5 L159.2 80.1 L149.4 80.7 L139.6 81.4 L129.8 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.2 108.1 L152.4 106.2 L168.7 104.5 L184.9 103.0 L201.2 101.6 L217.5 100.4 L199.2 92.7 L186.7 84.5 L178.7 77.2 L168.9 77.9 L159.1 78.8 L149.3 79.7 L139.5 80.7 L129.8 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L136.1 107.1 L152.2 104.3 L168.3 101.7 L184.4 99.3 L200.6 97.2 L216.9 95.4 L198.7 88.7 L186.3 81.1 L178.4 74.2 L168.6 75.3 L158.8 76.6 L149.1 78.0 L139.4 79.5 L129.7 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.8 105.7 L151.6 101.6 L167.4 97.8 L183.4 94.3 L199.5 91.2 L215.6 88.6 L197.6 83.2 L185.4 76.5 L177.6 70.1 L167.9 71.7 L158.2 73.6 L148.6 75.6 L139.0 77.9 L129.5 80.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L135.2 104.0 L150.5 98.3 L166.0 93.0 L181.6 88.2 L197.3 83.9 L213.2 80.1 L195.7 76.3 L183.8 70.7 L176.2 65.0 L166.6 67.3 L157.1 69.9 L147.7 72.8 L138.4 76.0 L129.2 79.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L134.3 102.1 L148.8 94.6 L163.6 87.6 L178.6 81.2 L193.9 75.4 L209.4 70.3 L192.6 68.3 L181.1 64.0 L173.8 59.1 L164.5 62.1 L155.3 65.6 L146.2 69.5 L137.4 73.7 L128.6 78.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L133.0 100.1 L146.3 90.7 L160.0 81.8 L174.2 73.6 L188.7 66.2 L203.7 59.6 L188.0 59.6 L177.2 56.6 L170.4 52.7 L161.4 56.6 L152.6 61.1 L144.1 66.0 L135.9 71.4 L127.8 77.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L131.3 98.2 L143.0 86.8 L155.2 76.0 L168.1 65.9 L181.6 56.7 L195.7 48.5 L181.5 50.6 L171.8 49.0 L165.6 45.9 L157.1 50.9 L149.0 56.4 L141.2 62.5 L133.8 69.0 L126.8 75.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L129.0 96.4 L138.6 83.2 L149.0 70.6 L160.2 58.6 L172.2 47.6 L185.1 37.6 L172.9 41.7 L164.5 41.6 L159.2 39.4 L151.5 45.4 L144.2 52.1 L137.5 59.2 L131.2 66.8 L125.4 74.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L126.4 95.0 L133.5 80.2 L141.5 66.0 L150.5 52.4 L160.6 39.6 L171.9 27.8 L162.2 33.7 L155.5 34.8 L151.3 33.5 L144.5 40.6 L138.4 48.3 L132.9 56.5 L128.1 65.1 L123.8 73.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L123.4 94.0 L127.6 78.2 L132.8 62.8 L139.3 47.8 L147.0 33.4 L156.1 19.8 L149.3 27.3 L144.7 29.4 L141.7 28.7 L136.3 36.8 L131.6 45.5 L127.7 54.5 L124.6 63.9 L122.0 73.4 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L120.2 93.7 L121.3 77.4 L123.5 61.2 L126.9 45.2 L131.8 29.6 L138.2 14.6 L134.8 23.1 L132.4 25.8 L131.0 25.5 L127.1 34.6 L124.2 44.0 L122.1 53.6 L120.8 63.3 L120.1 73.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L117.0 93.9 L114.9 77.7 L113.8 61.4 L114.0 45.1 L115.7 28.9 L118.9 12.9 L119.1 21.6 L119.3 24.7 L119.3 24.5 L117.4 34.1 L116.4 43.9 L116.3 53.8 L116.9 63.6 L118.2 73.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L114.0 94.8 L108.7 79.3 L104.5 63.6 L101.4 47.5 L99.6 31.3 L99.3 15.0 L103.2 23.4 L105.9 26.1 L107.6 25.8 L107.7 35.6 L108.8 45.4 L110.6 55.0 L113.2 64.5 L116.4 73.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L111.3 96.2 L103.2 82.0 L95.9 67.4 L89.6 52.3 L84.5 36.8 L80.6 20.9 L88.0 28.2 L93.1 30.2 L96.3 29.3 L98.6 38.9 L101.7 48.3 L105.5 57.3 L109.9 66.1 L114.8 74.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L109.0 97.9 L98.4 85.5 L88.5 72.5 L79.4 59.0 L71.1 44.9 L63.9 30.2 L74.4 35.7 L81.6 36.5 L86.2 34.9 L90.6 43.8 L95.5 52.3 L101.0 60.4 L107.0 68.2 L113.4 75.7 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L107.2 99.9 L94.6 89.4 L82.5 78.4 L71.0 66.9 L60.1 54.7 L50.0 41.9 L63.2 45.2 L72.1 44.5 L77.8 42.0 L83.9 49.7 L90.5 57.0 L97.4 64.0 L104.7 70.6 L112.3 76.9 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L105.8 101.9 L91.8 93.5 L78.1 84.6 L64.7 75.2 L51.8 65.3 L39.4 54.7 L54.5 55.6 L64.8 53.3 L71.4 49.7 L78.9 56.1 L86.7 62.1 L94.7 67.7 L103.0 73.1 L111.4 78.1 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.9 103.9 L89.8 97.4 L75.0 90.6 L60.4 83.4 L46.0 75.7 L31.9 67.4 L48.4 66.0 L59.7 62.0 L66.9 57.4 L75.4 62.3 L84.1 67.0 L92.9 71.3 L101.8 75.4 L110.9 79.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.3 105.6 L88.6 100.9 L73.0 96.0 L57.6 90.7 L42.3 85.1 L27.1 79.1 L44.5 75.4 L56.4 69.9 L64.0 64.4 L73.2 68.0 L82.4 71.4 L91.7 74.6 L101.1 77.5 L110.5 80.3 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L104.0 107.0 L87.9 103.8 L71.9 100.4 L56.0 96.8 L40.2 92.9 L24.4 88.8 L42.3 83.3 L54.6 76.6 L62.4 70.2 L71.9 72.7 L81.5 75.0 L91.1 77.2 L100.7 79.3 L110.3 81.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.8 108.0 L87.6 105.9 L71.4 103.7 L55.3 101.3 L39.1 98.7 L23.0 96.0 L41.2 89.2 L53.7 81.5 L61.6 74.5 L71.3 76.2 L81.0 77.7 L90.7 79.2 L100.5 80.5 L110.2 81.8 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.6 L87.5 107.2 L71.2 105.7 L54.9 104.0 L38.7 102.3 L22.5 100.4 L40.8 92.7 L53.3 84.5 L61.3 77.2 L71.0 78.3 L80.8 79.4 L90.6 80.4 L100.4 81.3 L110.2 82.2 L120.0 83.0 L120.0 95.2 Z;M120.0 110.0 L103.7 108.8 L87.4 107.6 L71.1 106.3 L54.9 105.0 L38.6 103.5 L22.3 101.9 L40.7 94.0 L53.2 85.5 L61.2 78.1 L71.0 79.1 L80.8 80.0 L90.6 80.8 L100.4 81.6 L110.2 82.3 L120.0 83.0 L120.0 95.2 Z"/><animate attributeName="fill" dur="2.7s" begin="-1.8s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="rgb(255,248,231);rgb(255,248,231);rgb(255,248,231);rgb(255,248,232);rgb(255,249,234);rgb(255,249,236);rgb(255,250,238);rgb(255,250,240);rgb(255,251,243);rgb(255,252,245);rgb(255,253,248);rgb(255,254,251);rgb(255,255,255);rgb(253,252,249);rgb(251,249,243);rgb(249,246,237);rgb(248,244,232);rgb(246,242,227);rgb(245,240,222);rgb(244,238,218);rgb(243,236,215);rgb(242,235,212);rgb(242,234,210);rgb(241,234,209);rgb(241,233,209)"/><animate attributeName="opacity" dur="2.7s" begin="-1.8s" repeatCount="indefinite" keyTimes="0.000;0.042;0.083;0.125;0.167;0.208;0.250;0.292;0.333;0.375;0.417;0.458;0.500;0.542;0.583;0.625;0.667;0.708;0.750;0.792;0.833;0.875;0.917;0.958;1.000" values="0;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;1;0"/></path><path d="M113 112 Q120 104 127 112 Q120 115 113 112 Z" fill="#06231a"/></svg></span>';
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
