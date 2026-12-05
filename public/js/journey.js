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
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "css/journey.css?v=1" });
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
  return `<img class="jp-img" data-src="${src(ch, p.id, 640)}"
    data-srcset="${src(ch, p.id, 640)} 640w, ${src(ch, p.id, 1280)} 1280w" data-share="${share}" sizes="${sizes}"
    width="${p.w}" height="${p.h}" alt="${esc(p.cap || "Khoảnh khắc ngày vui")}" decoding="async"
    style="background-image:url(${p.lqip})" draggable="false" />`;
}

const figure = (ch, p, cls, share, extra = "") =>
  `<figure class="jp-fig ${cls}">${extra}<div class="jp-frame">${img(ch.id, p, share)}</div>${
    p.cap ? `<figcaption>${esc(p.cap)}</figcaption>` : ""
  }</figure>`;

const tape = (k) => `<span class="jp-tape" style="--tr:${k % 2 ? 4 : -5}deg" aria-hidden="true"></span>`;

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

    let html;
    if (kind === "trio") {
      html = `<div class="jp-trio">${figure(ch, a, "jp-fig--wide", 0.9)}${figure(ch, b, "", 0.45)}${figure(ch, c, "", 0.45)}</div>`;
      i += 3;
    } else if (kind === "duo") {
      html = `<div class="jp-duo">${figure(ch, a, "", 0.85, k % 2 ? tape(k) : "")}${figure(ch, b, "", 0.85)}</div>`;
      i += 2;
    } else if (kind === "pair") {
      html = `<p class="jp-kicker">${esc(ch.chip)} · ${eventOf(ch).start.slice(8, 10)}.${eventOf(ch).start.slice(5, 7)}</p>
        <div class="jp-pair">${figure(ch, a, "", 0.45)}${figure(ch, b, "", 0.45)}</div>${sprig}`;
      i += 2;
    } else if (kind === "full") {
      html = `<div class="jp-full">${figure(ch, a, "jp-fig--corners", 0.9)}</div>`;
      i += 1;
    } else {
      html = `<div class="jp-pol-wrap">${figure(ch, a, `jp-polaroid ${L(a) ? "is-land" : ""}`, 0.85, tape(k))}${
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
        <p class="jo-num">${ch.num}</p><h3 class="jo-title">${esc(ch.title)}</h3>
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

  chips.innerHTML = CHAPTERS.map(
    (ch) => `<button type="button" class="jb-chip" data-chapter="${ch.id}">${esc(ch.chip)}</button>`,
  ).join("");

  /* ---------------------------------------------------------- geometry */

  function measure() {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const wide = Math.min((W - 40) / 2, (H - 16) * RATIO);
    const isSpread = W >= 860 && W > H * 1.05 && wide >= 300;
    // Phones: a taller page fills the portrait screen (portrait photos are 2:3).
    const w = isSpread ? wide : Math.min(W - 36, 520);
    const ratio = isSpread ? RATIO : clamp(w / (H - 16), 0.6, RATIO);
    return { isSpread, w: Math.floor(Math.min(w, (H - 16) * ratio)), ratio };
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
    for (const c of chips.children) c.setAttribute("aria-pressed", String(c.dataset.chapter === chapter));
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
      // A tap: left part goes back, the rest goes forward.
      if (e.type !== "pointerup" || Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) return;
      if (e.target.closest("button, a")) return;
      const r = stage.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      turn(x < (spread ? 0.5 : 0.3) ? -1 : 1);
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
    const k = e.key;
    if (k === "ArrowRight" || k === "PageDown") turn(1);
    else if (k === "ArrowLeft" || k === "PageUp") turn(-1);
    else if (k === "Home") goTo(0);
    else if (k === "End") goTo(pages.length - 1);
    else return;
    e.preventDefault();
  });

  let rt = 0;
  addEventListener("resize", () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      if (!dialog.open || busy) return;
      const m = measure();
      if (m.isSpread === spread && m.w === pw && m.ratio === ratio) return;
      const a = anchorPage();
      build({ index: a, kind: pages[a].kind });
    }, 160);
  });

  /* --------------------------------------------------------------- hint */

  let hint;
  function showHint() {
    if (touched || hint) return;
    hint = document.createElement("p");
    hint.className = "jb-hint";
    hint.textContent = matchMedia("(pointer: coarse)").matches
      ? "Vuốt hoặc chạm mép trang để lật"
      : "Kéo trang, bấm phím mũi tên hoặc chạm mép trang để lật";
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
