// Photo book "Xem lại hành trình" (after the wedding, from the countdown section).
//
// A hardcover book that opens on its cover and turns pages in 3D. Two-page spreads
// on wide screens, single pages on phones. Each leaf is a card with a front and a
// back face that rotates around the spine; the angle is driven by one rAF tween, so
// a drag follows the finger and a tap, key or arrow finishes the same motion.
// Photos come from js/journey-photos.js (npm run assets -- journey). A chapter
// without photos shows a "being developed" page instead.
// Code-split: main.js imports this on first use; css/journey.css loads with it.

import { CONFIG } from "./config.js";
import { JOURNEY } from "./journey-photos.js";
import { openDialog, reduceMotion } from "./ui.js";

const CHAPTERS = [
  { id: "an-hoi", event: "an-hoi", num: "Chương I", title: "Lễ Ăn Hỏi", tag: "Dạm ngõ", chip: "Ăn hỏi" },
  { id: "thanh-hon", event: "le-cuoi", num: "Chương II", title: "Lễ Thành Hôn", tag: "Vu quy", chip: "Thành hôn" },
];
const QUOTES = {
  "an-hoi": ["Hai trái tim chung một nhịp, hai gia đình chung một niềm vui.", "Ngày nhà trai sang hỏi"],
  "thanh-hon": ["Trăm năm tình viên mãn, bạc đầu nghĩa phu thê.", "Lời chúc của ông bà"],
};
const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const RATIO = 0.7; // page width / height
const TURN_MS = 820;
const DOUBLE_MS = 300; // max gap between the two taps of a double tap

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const eventOf = (ch) => CONFIG.events.find((e) => e.id === ch.event);

function dateLine(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd}, ${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`;
}

/* --------------------------------------------------------------- stylesheet */

let cssReady;
const loadCss = () =>
  (cssReady ??= new Promise((done) => {
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "css/journey.css?v=3" });
    link.onload = link.onerror = done;
    document.head.append(link);
  }));

export function prefetchJourney() {
  loadCss();
}

/* -------------------------------------------------------------- page markup */

const src = (ch, id, w) => `assets/journey/${ch}/${id}-${w}.webp`;

// Lazy: the real src is set by hydrate() when the leaf is near the open spread.
function img(ch, p, share) {
  const sizes = `${Math.round(share * 100)}vw`; // corrected in build() from the page width
  return `<img class="jp-img" data-shot="${ch}/${p.id}" data-src="${src(ch, p.id, 640)}"
    data-srcset="${src(ch, p.id, 640)} 640w, ${src(ch, p.id, 1280)} 1280w" data-share="${share}" sizes="${sizes}"
    width="${p.w}" height="${p.h}" alt="${esc(p.cap || "Khoảnh khắc ngày vui")}" decoding="async"
    style="background-image:url(${p.lqip})" draggable="false" />`;
}

const figure = (ch, p, cls, share, extra = "", inFrame = "") =>
  `<figure class="jp-fig ${cls}">${extra}<div class="jp-frame">${img(ch.id, p, share)}${inFrame}</div>${
    p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ""
  }</figure>`;

/* ------------------------------------------------------- stickers, motifs */

// One hidden <svg> in the dialog holds the gradients and symbols; pages and chips
// reference them with <use>, so 60 pages do not repeat the drawings.
const HEART = "M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2.2 0 3.7 1.2 5.4 3.2 1.7-2 3.2-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21Z";
const SPARK = "M0-5 1.2-1.2 5 0 1.2 1.2 0 5-1.2 1.2-5 0-1.2-1.2Z";
const DEFS = `<svg class="jp-defs" aria-hidden="true" focusable="false"><defs>
  <radialGradient id="jpg-heart" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#ffa3b8"/><stop offset=".42" stop-color="#d9476c"/><stop offset="1" stop-color="#8c1d3c"/></radialGradient>
  <linearGradient id="jpg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e0b0"/><stop offset=".42" stop-color="#c79a5b"/><stop offset=".68" stop-color="#f1d39a"/><stop offset="1" stop-color="#a87a42"/></linearGradient>
  <linearGradient id="jpg-satin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5aabd"/><stop offset=".5" stop-color="#d0607f"/><stop offset="1" stop-color="#9b2f4f"/></linearGradient>
  <symbol id="jps-heart" viewBox="0 0 24 24"><path d="${HEART}"/></symbol>
  <symbol id="jps-spark" viewBox="-6 -6 12 12"><path d="${SPARK}"/></symbol>
  <symbol id="jps-pin" viewBox="0 0 40 40">
    <ellipse cx="21" cy="33.5" rx="10" ry="2.4" fill="rgb(60 25 32 / .22)"/>
    <path transform="translate(4 2.5) scale(1.33)" d="${HEART}" fill="url(#jpg-heart)"/>
    <path d="M10.5 13.5c1.2-3 4.6-4 7-2.2" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="27.5" cy="12.5" r="1.4" fill="#fff" fill-opacity=".6"/></symbol>
  <symbol id="jps-tape" viewBox="0 0 100 28">
    <path d="M3 0h94l3 5.6-3 5.6 3 5.6-3 5.6 3 5.6H3l-3-5.6 3-5.6-3-5.6 3-5.6Z" fill="rgb(238 176 192 / .86)"/>
    <path d="M4 3.2h92M4 24.8h92" stroke="#fff" stroke-opacity=".7" stroke-width="1" stroke-dasharray="2 3"/>
    <g fill="#fff" fill-opacity=".92"><use href="#jps-heart" x="9" y="7" width="14" height="14"/><use href="#jps-heart" x="31" y="9" width="10" height="10"/>
    <use href="#jps-heart" x="45" y="6" width="16" height="16" fill="#c23a5c"/><use href="#jps-heart" x="65" y="9" width="10" height="10"/><use href="#jps-heart" x="79" y="7" width="14" height="14"/></g></symbol>
  <symbol id="jps-clip" viewBox="0 0 28 30">
    <g fill="none" stroke="url(#jpg-gold)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
    <path transform="translate(1 1) scale(1.08)" d="${HEART}"/><path transform="translate(6.4 6.6) scale(.63)" d="${HEART}"/></g></symbol>
  <symbol id="jps-bow" viewBox="0 0 64 50">
    <g fill="url(#jpg-satin)"><path d="M30 25 20 46l6-3 3 5 4-21Z"/><path d="M34 25l10 21-6-3-3 5-4-21Z"/>
    <path d="M32 23C22 8 4 6 6 18c2 12 18 10 26 5Z"/><path d="M32 23c10-15 28-17 26-5-2 12-18 10-26 5Z"/></g>
    <g fill="none" stroke="#8c2342" stroke-opacity=".38" stroke-width="1.2" stroke-linecap="round"><path d="M30 22c-6-6-13-9-18-7M34 22c6-6 13-9 18-7M29 24c-6 2-12 1-16-2M35 24c6 2 12 1 16-2"/></g>
    <ellipse cx="32" cy="23.5" rx="5" ry="5.6" fill="#b8405f"/><path d="M29.5 21c1-1.3 3-1.6 4.4-.6" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round"/></symbol>
  <symbol id="jps-hearts" viewBox="0 0 60 50">
    <use href="#jps-heart" x="16" y="13" width="30" height="30" fill="url(#jpg-heart)" transform="rotate(-12 31 28)"/>
    <use href="#jps-heart" x="1" y="1" width="18" height="18" fill="none" stroke="#c79a5b" stroke-width="2" transform="rotate(-20 10 10)"/>
    <use href="#jps-heart" x="42" y="2" width="14" height="14" fill="url(#jpg-gold)" transform="rotate(16 49 9)"/>
    <g fill="#e6c48f"><use href="#jps-spark" x="46" y="28" width="11" height="11"/><use href="#jps-spark" x="4" y="30" width="8" height="8"/><use href="#jps-spark" x="30" y="0" width="7" height="7"/></g></symbol>
  <symbol id="jps-corner" viewBox="0 0 40 40">
    <path d="M0 0h40L0 40Z" fill="url(#jpg-gold)"/><path d="M4 4h25L4 29Z" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width=".9"/>
    <use href="#jps-heart" x="6" y="6" width="12" height="12" fill="#fbf6ef"/></symbol>
  <symbol id="jpm-an-hoi" viewBox="0 0 32 32">
    <path d="M16 29C9 23 4 18 4 12.5 4 8.4 7 5.6 10.6 5.6c2.4 0 4.3 1.2 5.4 3 1.1-1.8 3-3 5.4-3C25 5.6 28 8.4 28 12.5 28 18 23 23 16 29Z" fill="url(#jpg-gold)" fill-opacity=".22" stroke="url(#jpg-gold)" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M16 8.6V26.5M16 13c-2.6-1.3-5.4-1.4-7.6-.4M16 13c2.6-1.3 5.4-1.4 7.6-.4M16 18.2c-2.2-.9-4.6-.8-6.4.3M16 18.2c2.2-.9 4.6-.8 6.4.3M16 8.6c0-2.2.7-4.2 2.4-5.8" fill="none" stroke="url(#jpg-gold)" stroke-width="1.2" stroke-linecap="round"/>
    <ellipse cx="25.6" cy="25" rx="3.3" ry="3.9" fill="url(#jpg-heart)"/><path d="M24.4 23.2c.4-.7 1.1-1 1.8-.9" stroke="#fff" stroke-opacity=".7" stroke-width=".9" fill="none" stroke-linecap="round"/></symbol>
  <symbol id="jpm-thanh-hon" viewBox="0 0 32 32">
    <g fill="none" stroke="url(#jpg-gold)" stroke-width="2.1"><circle cx="12" cy="19.5" r="7.5"/><circle cx="20" cy="19.5" r="7.5"/><path d="M19.5 19.5A7.5 7.5 0 0 1 16 25.84"/></g>
    <path d="M20 5.2l2.8 3.3-2.8 3-2.8-3Z" fill="#fff7ea" stroke="url(#jpg-gold)" stroke-width="1"/>
    <g class="jpm-spark" fill="#ffe7b8"><use href="#jps-spark" x="24" y="2" width="6" height="6"/><use href="#jps-spark" x="11" y="4.5" width="4.5" height="4.5"/></g></symbol>
</defs></svg>`;

const st = (kind, vb, cls = "", style = "") =>
  `<svg class="jp-st jp-st--${kind} ${cls}" viewBox="${vb}"${style ? ` style="${style}"` : ""} aria-hidden="true"><use href="#jps-${kind}"/></svg>`;
const sticker = {
  pin: (k) => st("pin", "0 0 40 40", "", `--tr:${k % 2 ? 8 : -6}deg`),
  tape: (k) => st("tape", "0 0 100 28", "", `--tr:${k % 2 ? 4 : -5}deg`),
  clip: () => st("clip", "0 0 28 30"),
  bow: () => st("bow", "0 0 64 50"),
  hearts: () => st("hearts", "0 0 60 50"),
};
const corners = `<svg class="jp-corner jp-corner--tl" viewBox="0 0 40 40" aria-hidden="true"><use href="#jps-corner"/></svg><svg class="jp-corner jp-corner--br" viewBox="0 0 40 40" aria-hidden="true"><use href="#jps-corner"/></svg>`;
const miniHeart = `<svg class="jp-mini" viewBox="0 0 24 24" aria-hidden="true"><use href="#jps-heart"/></svg>`;
const motif = (id, cls) => `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true"><use href="#jpm-${id}"/></svg>`;

function postmark(ch) {
  const d = eventOf(ch).start.slice(0, 10).split("-").reverse().join(".");
  return `<span class="jp-postmark" aria-hidden="true"><svg viewBox="0 0 100 100"><defs><path id="pm-${ch.id}" d="M50 50m-36 0a36 36 0 1 1 72 0a36 36 0 1 1-72 0"/></defs>
    <circle cx="50" cy="50" r="46" /><circle cx="50" cy="50" r="27" />
    <text><textPath href="#pm-${ch.id}" startOffset="2%">THẮNG ♥ OANH · ${ch.tag.toUpperCase()} · </textPath></text></svg><b>${d}</b></span>`;
}

const sprig = `<svg class="jp-sprig" viewBox="0 0 60 120" aria-hidden="true"><path d="M30 118C30 80 28 50 34 6" />
  <path d="M31 92c-12-2-18-10-20-20 10 1 18 8 20 20Zm1-22c12-3 17-12 18-22-10 2-17 10-18 22Zm-1-20c-10-4-14-12-14-21 9 2 14 10 14 21Zm2-18c9-4 12-11 12-19-8 2-12 9-12 19Z" class="leaf"/>
  <circle cx="34" cy="8" r="5" class="bud"/></svg>`;

// Photo pages: greedy layouts by orientation, varied so no two pages in a row match.
function photoPages(ch) {
  const data = JOURNEY[ch.id] ?? { photos: [] };
  const list = data.photos.filter((p) => p.id !== data.cover?.id);
  const pages = [];
  const L = (p) => p && p.w >= p.h;
  const P = (p) => p && p.h > p.w;
  let last = "";
  let i = 0;
  let k = 0;
  while (i < list.length) {
    const [a, b, c] = [list[i], list[i + 1], list[i + 2]];
    let kind;
    if (L(a) && P(b) && P(c) && last !== "trio") kind = "trio";
    else if (L(a) && L(b)) kind = "duo";
    else if (P(a) && P(b) && last !== "pair" && k % 3 !== 1) kind = "pair";
    else if (P(a)) kind = last === "full" ? "polaroid" : "full";
    else kind = "polaroid";

    // Stickers rotate with k so neighbouring pages wear different ones.
    let html;
    if (kind === "trio") {
      html = `<div class="jp-trio">${figure(ch, a, "jp-fig--wide", 0.9, k % 2 ? sticker.pin(k) : sticker.hearts())}${figure(ch, b, "", 0.45)}${figure(ch, c, "", 0.45)}</div>`;
      i += 3;
    } else if (kind === "duo") {
      const [top, low] = [
        [sticker.tape(k), sticker.hearts()],
        [sticker.bow(), ""],
        [sticker.pin(k), ""],
        [sticker.clip(), sticker.hearts()],
      ][k % 4];
      html = `<div class="jp-duo">${figure(ch, a, "", 0.85, top)}${figure(ch, b, "", 0.85, low)}</div>`;
      i += 2;
    } else if (kind === "pair") {
      html = `<p class="jp-kicker">${miniHeart}<span>${esc(ch.chip)} · ${eventOf(ch).start.slice(8, 10)}.${eventOf(ch).start.slice(5, 7)}</span>${miniHeart}</p>
        <div class="jp-pair">${figure(ch, a, "", 0.45, sticker.clip())}${figure(ch, b, "", 0.45)}</div>${sprig}`;
      i += 2;
    } else if (kind === "full") {
      html = `<div class="jp-full">${figure(ch, a, "jp-fig--corners", 0.9, k % 2 ? sticker.hearts() : "", corners)}</div>`;
      i += 1;
    } else {
      const deco = [sticker.pin, sticker.tape, sticker.clip][k % 3](k);
      html = `<div class="jp-pol-wrap">${figure(ch, a, `jp-polaroid ${L(a) ? "is-land" : ""}`, 0.85, deco)}${
        k % 2 ? postmark(ch) : sprig
      }</div>`;
      i += 1;
    }
    pages.push({ kind: `photos jp--${kind}`, chapter: ch.id, html });
    last = kind;
    k++;
  }
  return pages;
}

function guestName() {
  return (window.GUEST || "").trim();
}

function buildPages(spread) {
  const couple = `${CONFIG.groom.short} & ${CONFIG.bride.short}`;
  const coverPhoto = JOURNEY["an-hoi"]?.cover;
  const pages = [];
  const add = (p) => pages.push(p);

  add({
    kind: "cover",
    html: `<div class="jc-linen"></div><div class="jc-frame">
      <p class="jc-hy" aria-hidden="true">囍</p>
      <div class="jc-window">${coverPhoto ? img("an-hoi", coverPhoto, 0.6) : ""}</div>
      <p class="jc-title">Hành trình<br/>yêu thương</p>
      <p class="jc-names">${esc(couple)}</p>
      <p class="jc-date">28 · 29 . 11 . 2026</p></div>`,
  });
  if (spread)
    add({
      kind: "endpaper",
      html: `<div class="jp-plate"><span class="jp-plate-hy" aria-hidden="true">囍</span>
        <p>Thân tặng</p><p class="jp-plate-name">${esc(guestName() || "những người thương")}</p>
        <p class="jp-plate-from">từ ${esc(couple)}</p></div>`,
    });

  const g = guestName();
  add({
    kind: "note",
    label: "Lời ngỏ",
    html: `<p class="jp-hello">Thương gửi ${esc(g || "bạn")},</p>
      <p>Cuối tháng Mười Một năm ấy, hai gia đình nhỏ của chúng mình đã thành một nhà. Có lễ ăn hỏi rộn ràng tiếng cười, có ngày cưới ngập hoa và rất nhiều cái ôm.</p>
      <p>Cảm ơn bạn đã đến, đã chúc phúc và đã ở bên chúng mình. Cuốn sổ nhỏ này giữ lại những khoảnh khắc ấy, để mỗi lần lật giở, mình lại thấy mọi người ở đây.</p>
      <p class="jp-sign">${esc(couple)}</p>`,
  });
  add({ kind: "toc", label: "Mục lục", html: "" }); // filled once page numbers are known

  for (const ch of CHAPTERS) {
    // On a spread, an opener sits on the right page: pad the left with a quote.
    if (spread && pages.length % 2 === 1) {
      const [q, by] = QUOTES[ch.id];
      add({ kind: "quote", chapter: ch.id, html: `<blockquote><p>${esc(q)}</p><footer>${esc(by)}</footer></blockquote>` });
    }
    const ev = eventOf(ch);
    const cover = JOURNEY[ch.id]?.cover;
    add({
      kind: "opener",
      chapter: ch.id,
      start: true,
      html: `<div class="jo-photo">${cover ? img(ch.id, cover, 0.9) : `<div class="jo-blank">${sprig}</div>`}</div>
        <p class="jo-orn" aria-hidden="true"><span></span>${motif(ch.id, "jo-motif")}<span></span></p><p class="jo-num">${ch.num}</p><h3 class="jo-title">${esc(ch.title)}</h3>
        <p class="jo-meta">${esc(ch.tag)} · ${dateLine(ev.start)}</p>
        <p class="jo-venue">${esc(ev.venue)}</p>`,
    });
    const photos = photoPages(ch);
    if (photos.length) photos.forEach(add);
    else
      add({
        kind: "developing",
        chapter: ch.id,
        html: `<div class="jd-film" aria-hidden="true"><div class="jd-frame"><div class="jd-photo"></div><span class="jd-stamp">Đang tráng ảnh</span></div></div>
          <p class="jd-title">Những thước ảnh ngày ${esc(ch.chip.toLowerCase())} đang được tráng rửa</p>
          <p class="jd-text">Hẹn bạn quay lại cuốn sổ này trong ít ngày nữa nhé.</p>`,
      });
  }

  add({
    kind: "end",
    label: "Lời cảm ơn",
    html: `<p class="je-hy" aria-hidden="true">囍</p><p class="je-title">Cảm ơn bạn</p>
      <p>đã là một phần trong câu chuyện của chúng mình. Chúc bạn và gia đình luôn bình an, mạnh khỏe và thật nhiều niềm vui.</p>
      <p class="jp-sign">${esc(couple)}</p>
      <a class="je-wish" href="#guestbook" data-close>Viết lời chúc vào sổ lưu bút</a>`,
  });

  if (spread) {
    // Back cover must land on the back of the last leaf (an odd index).
    if (pages.length % 2 === 1) add({ kind: "blank", html: sprig });
    add({ kind: "endpaper is-back", html: "" });
  }
  add({ kind: "back", html: `<div class="jc-linen"></div><p class="jc-mono">T<i>&amp;</i>O</p><p class="jc-year">2026</p>` });

  // Folios: number the reading pages (between the covers).
  let n = 0;
  for (const p of pages) if (!/cover|endpaper|back/.test(p.kind)) p.folio = ++n;
  const total = n;
  const toc = pages.find((p) => p.kind === "toc");
  const entry = (label, page, sub = "") =>
    `<li><button type="button" data-goto="${pages.indexOf(page)}"><span class="jt-label">${label}${
      sub ? `<small>${sub}</small>` : ""
    }</span><span class="jt-dots"></span><span class="jt-num">${page.folio}</span></button></li>`;
  toc.html = `<h3 class="jt-title">Mục lục</h3><ol class="jt-list">
    ${entry("Lời ngỏ", pages.find((p) => p.kind === "note"))}
    ${CHAPTERS.map((ch) =>
      entry(`${ch.num}. ${esc(ch.title)}`, pages.find((p) => p.start && p.chapter === ch.id), dateLine(eventOf(ch).start)),
    ).join("")}
    ${entry("Lời cảm ơn", pages.find((p) => p.kind === "end"))}</ol>${sprig}`;

  for (const p of pages) {
    const chapter = CHAPTERS.find((c) => c.id === p.chapter);
    const head = p.kind.startsWith("photos") && chapter ? `<p class="jp-head">${esc(chapter.title)}</p>` : "";
    const folio = p.folio && !/opener/.test(p.kind) ? `<p class="jp-folio">${p.folio}</p>` : "";
    p.markup = `<div class="jp jp--${p.kind}">${head}${p.html}${folio}</div>`;
  }
  return { pages, total };
}

/* --------------------------------------------------------------------- book */

let book; // singleton, built on first open

function createBook() {
  const dialog = document.getElementById("journey-dialog");
  const stage = document.getElementById("jb-stage");
  const prevBtn = document.getElementById("jb-prev");
  const nextBtn = document.getElementById("jb-next");
  const count = document.getElementById("jb-count");
  const chips = document.getElementById("jb-chapters");

  let spread = false;
  let pages = [];
  let total = 0;
  let leaves = [];
  let flipped = 0; // leaves turned to the left
  let pw = 0;
  let ratio = RATIO;
  let busy = 0; // running turns
  let queued = 0;
  let touched = false;
  let el; // .jb-book

  dialog.insertAdjacentHTML("afterbegin", DEFS);

  // Chapter tabs: a motif (betel leaf and areca nut for the betrothal, rings for
  // the wedding), the name and the day; hearts rise from the one that turns on.
  const rise = `<span class="jb-chip-fx" aria-hidden="true">${'<svg viewBox="0 0 24 24"><use href="#jps-heart"/></svg>'.repeat(3)}</span>`;
  chips.innerHTML = CHAPTERS.map((ch, i) => {
    const [, m, d] = eventOf(ch).start.slice(0, 10).split("-");
    return `${i ? `<span class="jb-chip-sep" aria-hidden="true">${miniHeart}</span>` : ""}<button type="button" class="jb-chip jb-chip--${ch.id}" data-chapter="${ch.id}" aria-pressed="false">${motif(ch.id, "jb-chip-ico")}<span class="jb-chip-txt">${esc(ch.chip)}<small>${d}.${m}</small></span>${rise}</button>`;
  }).join("");
  const chipButtons = [...chips.querySelectorAll(".jb-chip")];

  /* ---------------------------------------------------------- geometry */

  // The stage's padding is room kept for the chrome (css/journey.css sets it per
  // screen shape); --jb-ribbon is how far the bookmark hangs, in page widths.
  function measure() {
    const cs = getComputedStyle(stage);
    const W = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const H = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 16;
    const rb = parseFloat(cs.getPropertyValue("--jb-ribbon")) || 0;
    // Two pages side by side on landscape stages, while a page stays readable
    // (a landscape phone included: a spread there beats one tiny page).
    const wide = Math.min((W - 40) / 2, H / (1 / RATIO + rb));
    const isSpread = W > H * 1.15 && wide >= (W >= 860 ? 300 : 190);
    if (isSpread) return { isSpread, w: Math.floor(wide), ratio: RATIO };
    // Phones: a taller page fills the portrait screen (portrait photos are 2:3).
    const w0 = Math.min(W - 36, 560);
    const ratio = clamp(w0 / (H - rb * w0), 0.6, RATIO);
    return { isSpread, w: Math.floor(Math.min(w0, H / (1 / ratio + rb))), ratio };
  }

  const maxFlip = () => (spread ? leaves.length : leaves.length - 1);
  // Page shown on the right (or the only page): keeps the place across rebuilds.
  const anchorPage = () => (spread ? Math.min(2 * flipped, pages.length - 1) : flipped);

  function build(anchorKey) {
    const m = measure();
    spread = m.isSpread;
    pw = m.w;
    ratio = m.ratio;
    ({ pages, total } = buildPages(spread));

    el = document.createElement("div");
    el.className = `jb-book ${spread ? "is-spread" : "is-single"}`;
    el.style.setProperty("--pw", `${pw}px`);
    el.style.setProperty("--ph", `${Math.round(pw / ratio)}px`);

    const faces = [];
    if (spread) for (let i = 0; i < pages.length; i += 2) faces.push([pages[i], pages[i + 1]]);
    else for (const p of pages) faces.push([p, null]);

    el.innerHTML =
      `<div class="jb-edge jb-edge--l" aria-hidden="true"></div><div class="jb-edge jb-edge--r" aria-hidden="true"></div>` +
      faces
        .map(
          ([front, back], i) => `<div class="jb-leaf" data-i="${i}">
            <div class="jb-face jb-front${/^(cover|back)$/.test(front.kind) ? " is-cover" : ""}" data-page="${pages.indexOf(front)}">${front.markup}</div>
            <div class="jb-face jb-back${back?.kind === "back" ? " is-cover" : ""}" ${back ? `data-page="${pages.indexOf(back)}"` : ""}>${
              back ? back.markup : '<div class="jp jp--verso"></div>'
            }</div></div>`,
        )
        .join("") +
      `<span class="jb-ribbon" aria-hidden="true"></span>`;

    // Real image sizes now that the page width is known.
    for (const im of el.querySelectorAll("img[data-share]")) im.sizes = `${Math.round(pw * im.dataset.share)}px`;

    stage.replaceChildren(el);
    leaves = [...el.querySelectorAll(".jb-leaf")];

    // Restore the place: the leaf whose page is (or follows) the anchor.
    if (anchorKey != null) {
      const idx = Math.max(0, pages.findIndex((p, i) => i >= anchorKey.index && p.kind === anchorKey.kind));
      flipped = clamp(spread ? Math.ceil(idx / 2) : idx, 0, maxFlip());
    }
    layout();
  }

  /* ------------------------------------------------------------- state */

  function setAngle(leaf, a) {
    const i = +leaf.dataset.i;
    const p = -a / 180;
    leaf.style.transform = `rotateY(${a}deg)`;
    // Light falls off as the page stands up, and comes back as it lies down.
    leaf.style.setProperty("--sf", (Math.sin(p * Math.PI) * 0.55 * (p < 0.5 ? 1 : 0.3)).toFixed(3));
    leaf.style.setProperty("--sb", (Math.sin(p * Math.PI) * 0.55 * (p > 0.5 ? 1 : 0.3)).toFixed(3));
    leaf.style.zIndex = p > 0.5 ? leaves.length + 1 + i : 3 * leaves.length - i;
    const s = (Math.sin(p * Math.PI) * 0.5).toFixed(3);
    el.style.setProperty("--cast-r", p < 0.5 ? s : 0);
    el.style.setProperty("--cast-l", p >= 0.5 ? s : 0);
  }

  function layout() {
    const n = leaves.length;
    leaves.forEach((leaf, i) => {
      if (leaf.classList.contains("is-turning")) return;
      const turned = i < flipped;
      leaf.style.transform = turned ? "rotateY(-180deg)" : "";
      leaf.style.zIndex = turned ? i + 1 : 2 * n - i;
      leaf.style.removeProperty("--sf");
      leaf.style.removeProperty("--sb");
      const near = spread ? i >= flipped - 2 && i <= flipped + 1 : i >= flipped && i <= flipped + 1;
      leaf.classList.toggle("is-far", !near);
    });
    el.style.setProperty("--cast-r", 0);
    el.style.setProperty("--cast-l", 0);
    // A closed book sits centered on its cover (front or back).
    el.dataset.state = flipped === 0 ? "closed" : spread && flipped === n ? "back" : "open";
    // Page-block thickness on each side.
    el.style.setProperty("--left", Math.min(flipped, 12));
    el.style.setProperty("--right", Math.min(n - flipped - 1, 12));
    hydrate();
    status();
  }

  function hydrate() {
    for (let i = Math.max(0, flipped - 2); i <= Math.min(leaves.length - 1, flipped + 3); i++) {
      for (const im of leaves[i].querySelectorAll("img[data-src]")) {
        im.srcset = im.dataset.srcset;
        im.src = im.dataset.src;
        im.removeAttribute("data-src");
      }
    }
  }

  function visiblePages() {
    if (!spread) return [pages[flipped]];
    return [pages[2 * flipped - 1], pages[2 * flipped]].filter(Boolean);
  }

  function status() {
    const vis = visiblePages();
    const folios = vis.map((p) => p.folio).filter(Boolean);
    count.textContent = folios.length
      ? `${folios.join("–")} / ${total}`
      : vis.some((p) => p.kind === "back")
        ? "Bìa sau"
        : "Bìa sổ";
    prevBtn.disabled = flipped === 0;
    nextBtn.disabled = flipped >= maxFlip();
    const chapter = vis.map((p) => p.chapter).filter(Boolean).pop();
    for (const c of chipButtons) c.setAttribute("aria-pressed", String(c.dataset.chapter === chapter));
    // Only the faces in view take part in focus order and the reading order.
    for (const face of el.querySelectorAll(".jb-face")) {
      const shown = vis.includes(pages[face.dataset.page]);
      face.inert = !shown;
      face.setAttribute("aria-hidden", String(!shown));
    }
  }

  /* ------------------------------------------------------------- motion */

  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
  const easeOut = (t) => 1 - (1 - t) ** 3;

  function tween(leaf, from, to, ms, fn = ease) {
    leaf.classList.add("is-turning");
    leaf.classList.remove("is-far");
    if (reduceMotion() || ms <= 0) {
      setAngle(leaf, to);
      return Promise.resolve();
    }
    return new Promise((done) => {
      const t0 = performance.now();
      const frame = (now) => {
        const t = clamp((now - t0) / ms, 0, 1);
        setAngle(leaf, from + (to - from) * fn(t));
        if (t < 1) requestAnimationFrame(frame);
        else done();
      };
      requestAnimationFrame(frame);
    });
  }

  const leafFor = (dir) => leaves[dir > 0 ? flipped : flipped - 1];
  const canTurn = (dir) => (dir > 0 ? flipped < maxFlip() : flipped > 0);

  async function finish(leaf, dir, from, ms, fn) {
    busy++;
    rustle();
    // The book recentres as it opens or closes.
    el.dataset.state = "open";
    if (spread && dir > 0 && flipped + 1 === leaves.length) el.dataset.state = "back";
    if (dir < 0 && flipped === 1) el.dataset.state = "closed";
    await tween(leaf, from, dir > 0 ? -180 : 0, ms, fn);
    leaf.classList.remove("is-turning");
    flipped += dir;
    busy--;
    layout();
    if (queued && !busy) {
      const q = queued;
      queued = 0;
      turn(q);
    }
  }

  function turn(dir) {
    touched = true;
    hideHint();
    if (!canTurn(dir)) return;
    if (busy) return void (queued = dir);
    finish(leafFor(dir), dir, dir > 0 ? 0 : -180, TURN_MS);
  }

  // Jumps riffle through up to 6 leaves; the rest switch instantly.
  async function goTo(pageIndex) {
    touched = true;
    hideHint();
    if (busy) return;
    const target = clamp(spread ? Math.ceil(pageIndex / 2) : pageIndex, 0, maxFlip());
    const dir = Math.sign(target - flipped);
    if (!dir) return;
    const dist = Math.abs(target - flipped);
    if (dist === 1) return turn(dir);
    const animated = reduceMotion() ? 0 : Math.min(dist, 6);
    flipped += dir * (dist - animated);
    layout();
    if (!animated) return;
    busy++;
    rustle();
    el.dataset.state = target === 0 ? "closed" : spread && target === leaves.length ? "back" : "open";
    const runs = [];
    for (let k = 0; k < animated; k++) {
      const leaf = leaves[dir > 0 ? flipped + k : flipped - 1 - k];
      leaf.classList.add("is-turning");
      leaf.classList.remove("is-far");
      runs.push(wait(k * 85).then(() => tween(leaf, dir > 0 ? 0 : -180, dir > 0 ? -180 : 0, 620)));
    }
    hydrateRange(target);
    await Promise.all(runs);
    for (const l of leaves) l.classList.remove("is-turning");
    flipped = target;
    busy--;
    layout();
  }

  function hydrateRange(target) {
    const keep = flipped;
    flipped = target;
    hydrate();
    flipped = keep;
  }

  /* -------------------------------------------------------------- input */

  let drag = null;
  let pending = null; // a first tap on a photo, waiting to see if a second follows

  // The photo under a tap (book cover excluded: a tap there opens the book).
  const shotAt = (t) => {
    const box = t.closest(".jp-frame, .jo-photo");
    return box && !box.closest(".jp--cover, [inert]") ? box.querySelector("img[data-shot]") : null;
  };

  // Full-screen viewer; on close the book turns to the last photo looked at.
  const viewer = createViewer(dialog, (key) => {
    const face = el.querySelector(`img[data-shot="${key}"]`)?.closest(".jb-face");
    if (face) goTo(+face.dataset.page);
  });

  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button, a")) return;
    drag = { x0: e.clientX, y0: e.clientY, t0: e.timeStamp, id: e.pointerId, mode: "maybe" };
  });

  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (drag.mode === "maybe") {
      if (busy) return; // a tap still counts (queued), a drag waits for the turn
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
      const dir = dx < 0 ? 1 : -1;
      if (!canTurn(dir)) return void (drag = null);
      drag.mode = "drag";
      clearTimeout(pending?.timer); // a drag right after a tap on a photo: drop that tap
      pending = null;
      drag.dir = dir;
      drag.leaf = leafFor(dir);
      drag.span = spread ? pw * 1.6 : pw * 0.95;
      stage.setPointerCapture(e.pointerId);
      touched = true;
      hideHint();
      el.dataset.state = "open";
    }
    const p = clamp((drag.dir > 0 ? -dx : dx) / drag.span, 0, 1);
    drag.p = p;
    drag.v = dx / Math.max(1, e.timeStamp - drag.t0);
    const a = drag.dir > 0 ? -180 * p : -180 + 180 * p;
    drag.leaf.classList.add("is-turning");
    drag.leaf.classList.remove("is-far");
    setAngle(drag.leaf, a);
    drag.a = a;
  });

  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.mode !== "drag") {
      // A tap: left part goes back, the rest goes forward. On a photo the turn
      // waits a beat, since a second tap there opens the photo full screen.
      if (e.type !== "pointerup" || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) return;
      if (e.target.closest("button, a")) return;
      const r = stage.getBoundingClientRect();
      const dir = (e.clientX - r.left) / r.width < (spread ? 0.5 : 0.3) ? -1 : 1;
      const shot = shotAt(e.target);
      const prev = pending;
      if (prev) {
        clearTimeout(prev.timer);
        pending = null;
        if (shot && prev.shot === shot && e.timeStamp - prev.t < DOUBLE_MS) return void viewer.open(shot);
        turn(prev.dir); // a tap elsewhere: the earlier one was a plain tap after all
      }
      if (!shot) return turn(dir);
      pending = { shot, dir, t: e.timeStamp, timer: setTimeout(() => ((pending = null), turn(dir)), DOUBLE_MS) };
      return;
    }
    const flick = Math.abs(d.v) > 0.45 && Math.sign(-d.v) === d.dir;
    if (d.p > 0.33 || flick) {
      finish(d.leaf, d.dir, d.a, Math.max(220, TURN_MS * (1 - d.p)), easeOut);
    } else {
      busy++;
      tween(d.leaf, d.a, d.dir > 0 ? 0 : -180, 320, easeOut).then(() => {
        d.leaf.classList.remove("is-turning");
        busy--;
        layout();
      });
    }
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);

  stage.addEventListener("click", (e) => {
    const go = e.target.closest("[data-goto]");
    if (go) goTo(+go.dataset.goto);
  });
  prevBtn.addEventListener("click", () => turn(-1));
  nextBtn.addEventListener("click", () => turn(1));
  chips.addEventListener("click", (e) => {
    const c = e.target.closest("[data-chapter]");
    if (c) goTo(pages.findIndex((p) => p.start && p.chapter === c.dataset.chapter));
  });

  // On document: focus can sit on <body> after a jump, outside the dialog.
  document.addEventListener("keydown", (e) => {
    if (!dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest?.("input, textarea")) return;
    if (viewer.isOpen()) return viewer.key(e);
    const k = e.key;
    if (k === "ArrowRight" || k === "PageDown") turn(1);
    else if (k === "ArrowLeft" || k === "PageUp") turn(-1);
    else if (k === "Home") goTo(0);
    else if (k === "End") goTo(pages.length - 1);
    else return;
    e.preventDefault();
  });

  // Rotating a phone or resizing a window rebuilds at the new size, keeping the
  // place; a resize that lands mid-turn waits for the turn to finish.
  let rt = 0;
  const refit = () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (!dialog.open || !el) return;
      if (busy || drag) return refit();
      const m = measure();
      if (m.isSpread === spread && m.w === pw && m.ratio === ratio) return;
      const a = anchorPage();
      build({ index: a, kind: pages[a].kind });
    }, 160);
  };
  addEventListener("resize", refit);
  screen.orientation?.addEventListener?.("change", refit);

  /* --------------------------------------------------------------- hint */

  let hint;
  function showHint() {
    if (touched || hint) return;
    hint = document.createElement("p");
    hint.className = "jb-hint";
    hint.textContent = matchMedia("(pointer: coarse)").matches
      ? "Vuốt để lật trang, chạm 2 lần vào ảnh để xem lớn"
      : "Kéo trang hoặc bấm phím mũi tên để lật, bấm đúp vào ảnh để xem lớn";
    stage.append(hint);
  }
  function hideHint() {
    hint?.classList.add("is-gone");
  }

  return {
    async open() {
      await loadCss();
      openDialog(dialog);
      if (!el) build();
      else if (measure().isSpread !== spread || measure().w !== pw) {
        const a = anchorPage();
        build({ index: a, kind: pages[a].kind });
      }
      dialog.classList.remove("is-entered");
      requestAnimationFrame(() => dialog.classList.add("is-entered"));
      // A closed book opens itself after a beat, like someone lifting the cover.
      if (flipped === 0 && !touched && !reduceMotion()) {
        await wait(1300);
        if (!dialog.open || flipped !== 0 || touched) return;
        turn(1);
        touched = false; // the guest has not turned a page yet: still show the hint
        await wait(1400);
        if (dialog.open && !touched) showHint();
      }
    },
  };
}

/* ------------------------------------------------------------------ viewer */

// Every photo of the book in reading order: per chapter its cover (the opener),
// then the rest.
const SHOTS = CHAPTERS.flatMap((ch) => {
  const d = JOURNEY[ch.id];
  if (!d) return [];
  const list = d.cover ? [d.cover, ...d.photos.filter((p) => p.id !== d.cover.id)] : d.photos;
  return list.map((p) => ({ ch, p, key: `${ch.id}/${p.id}` }));
});

const ICON = (name) => `<svg class="ico" aria-hidden="true"><use href="assets/icons.svg?v=4#i-${name}"/></svg>`;

// A double-tapped photo grows out of its page to fill the screen (cover crop to
// the whole frame), then arrows, keys and swipes walk through the whole book.
// Swipe down, Esc, the close button, a tap beside the photo or another double tap
// close it; the photo shrinks back into the page if it is still the one opened.
function createViewer(dialog, onClose) {
  dialog.insertAdjacentHTML(
    "beforeend",
    `<div class="jv" id="jv" role="dialog" aria-modal="true" aria-label="Xem ảnh" hidden>
      <div class="jv-ambient" aria-hidden="true"></div>
      <header class="jv-top"><p class="jv-count" aria-live="polite"></p>
        <button type="button" class="jv-btn jv-close" aria-label="Đóng ảnh">${ICON("x-light")}</button></header>
      <div class="jv-stage"><img class="jv-img" alt="" draggable="false" decoding="async" /></div>
      <div class="jv-foot"><p class="jv-cap"></p><p class="jv-meta"></p></div>
      <button type="button" class="jv-btn jv-nav jv-prev" aria-label="Ảnh trước">${ICON("arrow-left-light")}</button>
      <button type="button" class="jv-btn jv-nav jv-next" aria-label="Ảnh sau">${ICON("arrow-right-light")}</button>
    </div>`,
  );
  const root = dialog.querySelector("#jv");
  const stage = root.querySelector(".jv-stage");
  const pic = root.querySelector(".jv-img");
  const ambient = root.querySelector(".jv-ambient");
  const count = root.querySelector(".jv-count");
  const cap = root.querySelector(".jv-cap");
  const meta = root.querySelector(".jv-meta");
  const behind = [...dialog.children].filter((c) => c !== root && !c.classList.contains("jp-defs"));

  let index = 0;
  let origin = null; // the page photo it opened from
  let startKey = "";
  let seq = 0;
  let returnFocus = null;
  let closing = false;

  const srcset = (s) => `${src(s.ch.id, s.p.id, 640)} 640w, ${src(s.ch.id, s.p.id, 1280)} 1280w`;

  // The photo's box when it fits the stage.
  function fit(p) {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const k = Math.min(W / p.w, H / p.h);
    return { w: Math.round(p.w * k), h: Math.round(p.h * k) };
  }

  function size() {
    const { w, h } = fit(SHOTS[index].p);
    pic.style.width = `${w}px`;
    pic.style.height = `${h}px`;
    pic.sizes = `${w}px`;
  }

  function preload(s) {
    const im = new Image();
    im.sizes = `${fit(s.p).w}px`;
    im.srcset = srcset(s);
    im.src = src(s.ch.id, s.p.id, 1280);
    return im.decode().catch(() => {});
  }

  async function show(i, dir = 0) {
    index = (i + SHOTS.length) % SHOTS.length;
    const s = SHOTS[index];
    const token = ++seq;
    count.textContent = `${index + 1} / ${SHOTS.length}`;
    cap.textContent = s.p.cap || "Khoảnh khắc ngày vui";
    meta.textContent = `${s.ch.title} · ${dateLine(eventOf(s.ch).start)}`;
    ambient.style.backgroundImage = `url(${s.p.lqip})`;
    const animate = dir && !reduceMotion();
    if (animate) {
      pic.style.setProperty("--dir", dir);
      pic.classList.add("is-out");
    }
    await Promise.all([preload(s), animate ? wait(170) : null]);
    if (token !== seq) return; // a newer step took over
    pic.classList.remove("is-out", "is-drag");
    pic.style.translate = "";
    pic.style.opacity = "";
    pic.alt = s.p.cap || "Khoảnh khắc ngày vui";
    pic.style.backgroundImage = `url(${s.p.lqip})`;
    size();
    pic.srcset = srcset(s);
    pic.src = src(s.ch.id, s.p.id, 1280);
    if (animate) {
      pic.classList.add("is-in");
      pic.getBoundingClientRect();
      pic.classList.remove("is-in");
    }
    for (const n of [index + 1, index - 1]) preload(SHOTS[(n + SHOTS.length) % SHOTS.length]);
  }

  // The transform that lays the fitted photo over the page photo's box,
  // cropped the way the page crops it (object-fit: cover, 32% from the top).
  function fromBox(box) {
    const r = box.getBoundingClientRect();
    const t = pic.getBoundingClientRect();
    if (!r.width || !t.width) return null;
    const k = Math.max(r.width / t.width, r.height / t.height);
    const cx = (t.width - r.width / k) / 2;
    const cy = t.height - r.height / k;
    const ty = r.top + r.height / 2 - (t.top + t.height / 2) - (cy * 0.32 + r.height / k / 2 - t.height / 2) * k;
    const tx = r.left + r.width / 2 - (t.left + t.width / 2);
    return {
      transform: `translate(${tx}px, ${ty}px) scale(${k})`,
      clipPath: `inset(${cy * 0.32}px ${cx}px ${cy * 0.68}px ${cx}px round ${4 / k}px)`,
    };
  }
  const flat = { transform: "none", clipPath: "inset(0px 0px 0px 0px round 0px)" };

  function open(img) {
    if (!root.hidden) return;
    const i = SHOTS.findIndex((s) => s.key === img.dataset.shot);
    if (i < 0) return;
    origin = img.closest(".jp-frame, .jo-photo");
    startKey = SHOTS[i].key;
    returnFocus = document.activeElement;
    closing = false;
    root.hidden = false;
    for (const c of behind) c.inert = true;
    index = i;
    // Start from the page's own rendition (already decoded) so the zoom has a picture.
    const s = SHOTS[i];
    pic.removeAttribute("srcset");
    pic.src = img.currentSrc || src(s.ch.id, s.p.id, 640);
    size();
    show(i);
    root.classList.add("is-on");
    root.querySelector(".jv-close").focus({ preventScroll: true });
    if (reduceMotion()) return;
    const from = fromBox(origin);
    if (from) pic.animate([from, flat], { duration: 420, easing: "cubic-bezier(0.16, 1, 0.3, 1)" });
  }

  async function close() {
    if (root.hidden || closing) return;
    closing = true;
    seq++;
    const key = SHOTS[index].key;
    root.classList.remove("is-on");
    const back = key === startKey && origin?.isConnected && !origin.closest("[inert]:not(.jb-stage)");
    for (const c of behind) c.inert = false; // the book face's own inert state is unchanged
    if (!reduceMotion()) {
      const to = back ? fromBox(origin) : { transform: "scale(0.92)", opacity: 0 };
      if (to) await pic.animate([back ? flat : { transform: "none", opacity: 1 }, to], {
        duration: back ? 360 : 240,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "forwards",
      }).finished.catch(() => {});
    }
    root.hidden = true;
    for (const a of pic.getAnimations()) a.cancel();
    pic.removeAttribute("src");
    pic.removeAttribute("srcset");
    returnFocus?.focus?.({ preventScroll: true });
    if (key !== startKey) onClose(key);
  }

  const go = (step) => show(index + step, step);

  root.querySelector(".jv-close").addEventListener("click", close);
  root.querySelector(".jv-prev").addEventListener("click", () => go(-1));
  root.querySelector(".jv-next").addEventListener("click", () => go(1));

  // Esc (and Android's back gesture) close the photo, not the whole book.
  dialog.addEventListener(
    "cancel",
    (e) => {
      if (root.hidden) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    },
    true,
  );

  // Swipe sideways to step, down to close; the photo follows the finger.
  let p0 = null;
  let lastTap = 0;
  stage.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button > 0) return;
    p0 = { x: e.clientX, y: e.clientY, t: e.timeStamp, axis: "" };
  });
  stage.addEventListener("pointermove", (e) => {
    if (!p0 || !e.isPrimary) return;
    const dx = e.clientX - p0.x;
    const dy = e.clientY - p0.y;
    if (!p0.axis) {
      if (Math.hypot(dx, dy) < 10) return;
      p0.axis = Math.abs(dx) > Math.abs(dy) ? "x" : dy > 0 ? "y" : "none";
      if (p0.axis !== "none") stage.setPointerCapture(e.pointerId);
    }
    if (p0.axis === "x") {
      pic.classList.add("is-drag");
      pic.style.translate = `${dx * 0.7}px 0`;
    } else if (p0.axis === "y") {
      pic.classList.add("is-drag");
      pic.style.translate = `0 ${Math.max(0, dy)}px`;
      pic.style.opacity = String(1 - Math.min(0.6, Math.max(0, dy) / 400));
    }
  });
  const up = (e) => {
    if (!p0) return;
    const d = p0;
    p0 = null;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const fast = Math.abs(d.axis === "x" ? dx : dy) / Math.max(1, e.timeStamp - d.t) > 0.5;
    pic.classList.remove("is-drag");
    if (e.type === "pointerup" && d.axis === "x" && (Math.abs(dx) > 60 || (fast && Math.abs(dx) > 25))) return void go(dx < 0 ? 1 : -1);
    if (e.type === "pointerup" && d.axis === "y" && (dy > 110 || (fast && dy > 40))) return void close();
    pic.style.translate = "";
    pic.style.opacity = "";
    if (e.type !== "pointerup" || d.axis) return;
    // A tap beside the photo closes; a double tap on it closes too.
    if (e.target !== pic) return void close();
    if (e.timeStamp - lastTap < DOUBLE_MS) return void ((lastTap = 0), close());
    lastTap = e.timeStamp;
  };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);

  addEventListener("resize", () => {
    if (!root.hidden) size();
  });

  return {
    open,
    isOpen: () => !root.hidden,
    key(e) {
      const k = e.key;
      if (k === "ArrowRight" || k === "PageDown") go(1);
      else if (k === "ArrowLeft" || k === "PageUp") go(-1);
      else if (k === "Home") show(0, -1);
      else if (k === "End") show(SHOTS.length - 1, 1);
      else if (k === "Escape") close();
      else return;
      e.preventDefault();
    },
  };
}

/* ------------------------------------------------------------------- sound */

// A short paper rustle (filtered noise), only while the background music is on.
let actx;
let noise;
function rustle() {
  const music = document.getElementById("bg-music");
  if (!music || music.paused || reduceMotion()) return;
  try {
    actx ??= new AudioContext();
    if (!noise) {
      const len = Math.floor(actx.sampleRate * 0.42);
      noise = actx.createBuffer(1, len, actx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.min(1, t / 0.12) * (1 - t) ** 2.2;
      }
    }
    const s = actx.createBufferSource();
    s.buffer = noise;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    const f = new BiquadFilterNode(actx, { type: "bandpass", frequency: 2400, Q: 0.7 });
    const g = new GainNode(actx, { gain: 0.09 });
    s.connect(f).connect(g).connect(actx.destination);
    s.start();
  } catch {
    /* audio is a nicety */
  }
}

export function openJourney() {
  book ??= createBook();
  return book.open();
}
