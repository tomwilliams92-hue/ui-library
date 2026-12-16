/* Tom's UI library page. Plain JS, no build step.
   Data: library.json (relative, so it works on localhost and on GitHub Pages). */
"use strict";

const $ = (s, el = document) => el.querySelector(s);
const ICON = {
  copy: '<svg class="i-copy" aria-hidden="true" viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  done: '<svg class="i-done" aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>',
  fail: '<svg class="i-fail" aria-hidden="true" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  ext: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>',
  open: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  keep: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>',
  bin: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  close: '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
};
const PRICE = { free: "Free", "free+paid": "Free + paid", paid: "Paid" };
const LOAD_TIMEOUT = 8000;

const S = {
  data: null,
  cat: "all",          // "all", a category code, or "sources"
  q: "",
  binned: false,       // show the Binned filter
  readonly: false,
};

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* Only http(s) links and plain relative paths; anything else (javascript:, data:) is dropped. */
function safeUrl(u) {
  const v = String(u ?? "").trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) || v.startsWith("//")) return "";
  return v;
}

/* ---------- data ---------- */
async function load() {
  try {
    const r = await fetch("library.json", { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    S.data = await r.json();
  } catch (e) {
    showError(e);
    return;
  }
  S.readonly = S.data.readonly === true;
  let fromHash = "";
  try { fromHash = decodeURIComponent(location.hash.slice(1)); } catch { /* a malformed hash just opens All */ }
  if (fromHash === "sources" || catByCode(fromHash)) S.cat = fromHash;
  render();
}

function showError(e) {
  $("#summary").textContent = "Couldn't load the library";
  $("#library").innerHTML = `<div class="empty">
    <h2>The library didn't load</h2>
    <p>The page couldn't read library.json (${esc(e.message)}). If this is the Mac version, the library server may have stopped. It restarts on its own within a few seconds.</p>
    <button type="button" class="btn primary" id="retry">Try again</button></div>`;
  $("#retry").addEventListener("click", () => location.reload());
}

const catByCode = (c) => (S.data?.categories || []).find((x) => x.code === c);
const sourceById = (id) => (S.data?.sources || []).find((x) => x.id === id);
const libraryCats = () => S.data.categories.filter((c) => c.depth !== "sources");

function visibleItems() {
  const want = S.binned ? "bin" : null;
  return S.data.items.filter((it) => (want ? it.state === "bin" : it.state !== "bin"));
}

function matches(it, q) {
  if (!q) return true;
  const src = sourceById(it.source);
  const hay = [it.name, it.ref, it.source, src?.name].join(" ").toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

/* ---------- render ---------- */
function render() {
  renderSummary();
  renderTabs();
  renderWarnings();
  if (S.cat === "sources") {
    $("#library").hidden = true;
    $("#sources").hidden = false;
    renderSources();
  } else {
    $("#sources").hidden = true;
    $("#library").hidden = false;
    renderLibrary();
  }
}

function renderSummary() {
  const live = S.data.items.filter((i) => i.state !== "bin");
  const kept = live.filter((i) => i.state === "keep").length;
  const srcs = S.data.sources.length;
  $("#summary").textContent =
    `${live.length} component${live.length === 1 ? "" : "s"}` +
    (kept ? `, ${kept} kept` : "") +
    `, ${srcs} source site${srcs === 1 ? "" : "s"}`;
  const b = $("#binned");
  const nBin = S.data.items.filter((i) => i.state === "bin").length;
  // only offer the Binned filter once something is binned (keeps the search wide on phones)
  b.hidden = S.readonly || (!nBin && !S.binned);
  $("#binned-n").textContent = nBin;
  b.setAttribute("aria-pressed", String(S.binned));
}

/* Per-category counts. Pass the search text to count only matches. */
function counts(q = "") {
  q = q.trim().toLowerCase();
  const n = {};
  for (const it of visibleItems()) if (matches(it, q)) n[it.category] = (n[it.category] || 0) + 1;
  return n;
}

function renderTabs() {
  // Which tabs show is fixed by what's in the library, so tabs don't jump
  // about while typing; the numbers follow the search box.
  const has = counts();
  const n = counts(S.q);
  const total = Object.values(n).reduce((a, b) => a + b, 0);
  // Show every category that has items, plus the first batch so the
  // core set is always there to fill.
  const cats = libraryCats().filter((c) => has[c.code] || c.batch === 1);
  if (S.cat !== "all" && S.cat !== "sources" && !cats.some((c) => c.code === S.cat)) {
    const c = catByCode(S.cat);
    if (c && c.depth !== "sources") cats.push(c);
  }
  const tab = (code, label, count, id) => `<button type="button" role="tab" class="tab"
      data-cat="${esc(code)}" ${id ? `id="${id}"` : ""}
      aria-selected="${S.cat === code}" tabindex="${S.cat === code ? 0 : -1}">${esc(label)}${
      count == null ? "" : ` <span class="n${count ? "" : " zero"}">${count}</span>`}</button>`;
  $("#tabs").innerHTML =
    tab("all", "All", total) +
    cats.map((c) => tab(c.code, c.name, n[c.code] || 0)).join("") +
    tab("sources", "Sources", S.data.sources.length, "tab-sources");
  const sel = $(`#tabs .tab[aria-selected="true"]`);
  sel?.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
}

function renderWarnings() {
  const w = S.readonly ? [] : S.data.warnings || [];
  const box = $("#warnings");
  box.hidden = !w.length;
  if (!w.length) return;
  box.innerHTML = `<details><summary>${w.length} item${w.length === 1 ? "" : "s"} skipped because of a problem</summary>
    <ul>${w.map((x) => `<li>${esc(typeof x === "string" ? x : JSON.stringify(x))}</li>`).join("")}</ul></details>`;
}

function sortItems(list) {
  // Kept first within a category, then by ref.
  return list.slice().sort((a, b) =>
    (b.state === "keep") - (a.state === "keep") || a.ref.localeCompare(b.ref));
}

function renderLibrary() {
  unobserveAll();
  const q = S.q.trim().toLowerCase();
  const pool = visibleItems().filter((it) => matches(it, q));
  const cats = S.cat === "all" ? libraryCats() : [catByCode(S.cat)];
  const parts = [];
  for (const c of cats) {
    const items = sortItems(pool.filter((it) => it.category === c.code));
    if (S.cat === "all" && !items.length) continue;
    parts.push(categoryBlock(c, items, q));
  }
  const lib = $("#library");
  lib.setAttribute("aria-label", S.cat === "all" ? "All components" : catByCode(S.cat)?.name || "Library");
  if (!parts.length) {
    lib.innerHTML = emptyState(q);
  } else {
    lib.innerHTML = parts.join("");
  }
  lib.querySelectorAll("article.card").forEach(observe);
}

function emptyState(q) {
  if (q) {
    return `<div class="empty"><h2>Nothing matches “${esc(S.q.trim())}”</h2>
      <p>Search looks at the name, the ref (like hero-012) and the source site.</p>
      <button type="button" class="btn" data-act="clear-search">Clear search</button></div>`;
  }
  if (S.binned) {
    return `<div class="empty"><h2>The bin is empty</h2><p>Anything you bin shows up here, and you can keep it again from here.</p></div>`;
  }
  return `<div class="empty"><h2>No components yet</h2>
    <p>Ask Claude to fill a category and the working demos will appear here.</p></div>`;
}

function categoryBlock(c, items, q) {
  const fillText = `Fill ${c.name} in my UI library with 10 more`;
  const fill = S.readonly ? "" : `<span class="fill-wrap">
      <button type="button" class="btn" data-act="fill" data-text="${esc(fillText)}">${ICON.copy}${ICON.done}${ICON.fail}Fill this category<span class="visually-hidden">: copy a request for 10 more ${esc(c.name.toLowerCase())}</span></button>
      <span class="tip" role="status"></span></span>`;
  let body;
  if (items.length) {
    body = `<div class="grid">${items.map((it) => card(it, c)).join("")}</div>`;
  } else if (q) {
    body = `<div class="empty"><p>Nothing in ${esc(c.name)} matches “${esc(S.q.trim())}”.</p>
      <button type="button" class="btn" data-act="search-all">Search all categories</button></div>`;
  } else if (S.binned) {
    body = `<div class="empty"><p>Nothing binned in ${esc(c.name)}.</p></div>`;
  } else {
    body = `<div class="empty"><p>No ${esc(c.name.toLowerCase())} yet. Use “Fill this category” and paste the request to Claude.</p></div>`;
  }
  return `<section class="cat" aria-labelledby="h-${esc(c.code)}">
    <div class="cat-head"><div class="titles"><h2 id="h-${esc(c.code)}">${esc(c.name)}</h2>
      <span class="count">${items.length}</span></div>${fill}</div>${body}</section>`;
}

function logo(src, name, cls = "logo") {
  if (safeUrl(src?.logo)) return `<img class="${cls}" src="${esc(safeUrl(src.logo))}" alt="" width="20" height="20" loading="lazy">`;
  const letter = (name || "?").trim().charAt(0).toUpperCase();
  return `<span class="${cls} logo-text" aria-hidden="true">${esc(letter)}</span>`;
}

function badgeHtml(state) {
  return state === "keep" ? `<span class="badge">${ICON.keep}Kept</span>`
    : state === "bin" ? `<span class="badge binned">Binned</span>` : "";
}

function card(it, c) {
  const src = sourceById(it.source);
  const srcName = src?.name || it.source;
  const srcUrl = safeUrl(it.source_url) || safeUrl(src?.url);
  const demo = `items/${encodeURIComponent(it.ref)}/demo.html`;
  const kept = it.state === "keep";
  const binned = it.state === "bin";
  const name = `<span class="visually-hidden"> ${esc(it.name)}</span>`;
  // Keep's label stays "Keep"; aria-pressed and the badge carry the state.
  // Binned cards have no Bin button: Keep is how they come back.
  const acts = S.readonly ? "" : `
      <button type="button" class="btn" data-act="keep" aria-pressed="${kept}">${ICON.keep}Keep${name}</button>${
      binned ? "" : `
      <button type="button" class="btn danger" data-act="bin">${ICON.bin}Bin${name}</button>`}`;
  return `<article class="card frame-${esc(c.frame)}" data-ref="${esc(it.ref)}" data-state="${esc(it.state)}" aria-labelledby="n-${esc(it.ref)}">
    <div class="frame">
      <iframe class="demo" title="${esc(it.name)} demo" data-src="${demo}" src="about:blank"
        sandbox="allow-scripts allow-same-origin" loading="lazy" tabindex="-1"></iframe>
    </div>
    <div class="body">
      <div class="name-row"><h3 id="n-${esc(it.ref)}">${esc(it.name)}</h3>${badgeHtml(it.state)}</div>
      <div class="meta-row">
      ${srcUrl ? `<a class="src" href="${esc(srcUrl)}" target="_blank" rel="noopener">${logo(src, srcName)}${esc(srcName)} <span aria-hidden="true">↗</span><span class="visually-hidden">(opens the source site)</span></a>`
        : `<span class="src">${logo(src, srcName)}${esc(srcName)}</span>`}
      <div class="ref"><code>${esc(it.ref)}</code>
        <button type="button" class="icon-btn" data-act="copy" data-text="Use ${esc(it.ref)} from my UI library"
          aria-label="Copy ref ${esc(it.ref)}">${ICON.copy}${ICON.done}${ICON.fail}</button>
        <span class="tip" role="status"></span></div>
      </div>
      <div class="acts">
        <a class="btn open" href="${demo}" target="_blank" rel="noopener">${ICON.open}Open${name}<span class="visually-hidden"> (new tab)</span></a>${acts}
      </div>
    </div>
  </article>`;
}

function renderSources() {
  const list = S.data.sources;
  const q = S.q.trim().toLowerCase();
  const shown = list.filter((s) => !q || [s.name, s.line, s.id].join(" ").toLowerCase().includes(q));
  const box = $("#sources");
  if (!list.length) {
    box.innerHTML = `<div class="empty"><h2>No source sites yet</h2><p>The list of component sites hasn't been added yet.</p></div>`;
    return;
  }
  if (!shown.length) {
    box.innerHTML = emptyState(q);
    return;
  }
  box.innerHTML = `<div class="cat-head"><div class="titles"><h2>Sources</h2><span class="count">${shown.length}</span></div></div>
    <div class="grid">${shown.map((s) => `
      <article class="source" data-id="${esc(s.id)}">
        ${logo(s, s.name)}
        <div class="meta"><h3>${esc(s.name)}</h3><p class="line">${esc(s.line)}</p></div>
        <div class="foot"><span class="price ${s.price === "free" ? "free" : s.price === "paid" ? "paid" : ""}">${esc(PRICE[s.price] || s.price)}</span>
          ${safeUrl(s.url) ? `<a class="btn primary" href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener">Open<span class="visually-hidden"> ${esc(s.name)}</span>${ICON.ext}</a>` : ""}</div>
      </article>`).join("")}</div>`;
  // 28 small logos: load them straight away rather than lazily.
  box.querySelectorAll(".source img.logo").forEach((img) => { img.width = 40; img.height = 40; img.loading = "eager"; });
}

/* ---------- lazy demos ---------- */
const timers = new WeakMap();
const near = new IntersectionObserver((entries) => {
  for (const e of entries) if (e.isIntersecting) start($("iframe.demo", e.target));
}, { rootMargin: "600px" });
const far = new IntersectionObserver((entries) => {
  for (const e of entries) if (!e.isIntersecting) stop($("iframe.demo", e.target));
}, { rootMargin: "1800px" });

function observe(card) {
  near.observe(card);
  far.observe(card);
  fit(card);
}
function unobserveAll() {
  near.disconnect();
  far.disconnect();
}

function start(f) {
  if (!f || f.dataset.live) return;
  f.dataset.live = "1";
  clearMsg(f);
  clearTimeout(timers.get(f));
  timers.set(f, setTimeout(() => failed(f), LOAD_TIMEOUT));
  f.addEventListener("load", onLoad);
  f.src = f.dataset.src;
}
function stop(f) {
  if (!f || !f.dataset.live) return;
  delete f.dataset.live;
  clearTimeout(timers.get(f));
  f.removeEventListener("load", onLoad);
  f.src = "about:blank";
}
function onLoad(ev) {
  const f = ev.currentTarget;
  if (!f.dataset.live || f.src === "about:blank") return;
  clearTimeout(timers.get(f));
  clearMsg(f);
  // A demo that loaded but drew nothing (blank file, script error, server
  // error page) counts as failed too. Same-origin, so the body is readable.
  let empty = false;
  try {
    const doc = f.contentDocument, b = doc?.body;
    empty = !b || (!b.childElementCount && !b.textContent.trim()) ||
      doc.title === "Error response" ||
      !b.querySelector(":not(script):not(style):not(template)");
  } catch { /* not readable: trust the load event */ }
  if (empty) failed(f);
}
function failed(f) {
  const frame = f.parentElement;
  clearMsg(f);
  const m = document.createElement("div");
  m.className = "frame-msg";
  m.innerHTML = `<p>Didn't load</p><button type="button" class="btn" data-act="reload">Try again</button>`;
  frame.append(m);
}
function clearMsg(f) {
  f.parentElement.querySelector(".frame-msg")?.remove();
}

/* Wide/tall demos are drawn at desktop width and scaled down to fit. */
const fitter = new ResizeObserver((entries) => {
  for (const e of entries) setScale(e.target);
});
function fit(card) {
  fitter.observe($(".frame", card));
}
function setScale(frame) {
  const card = frame.closest(".card");
  const w = frame.clientWidth;
  if (!w) return;
  const design = card.classList.contains("frame-wide") || card.classList.contains("frame-tall") ? 1280
    : card.classList.contains("frame-medium") ? 640 : 0;
  const k = design && w < design ? w / design : 1;
  frame.style.setProperty("--k", k.toFixed(4));
  frame.style.setProperty("--vw", k < 1 ? `${design}px` : "100%");
}

/* ---------- copy ---------- */
const copyTimers = new WeakMap();
async function copy(btn) {
  const text = btn.dataset.text;
  try {
    await navigator.clipboard.writeText(text);
    report(btn, true);
  } catch {
    report(btn, false);
  }
}
function report(btn, ok) {
  const tip = btn.nextElementSibling;
  btn.removeAttribute("data-copied");
  btn.removeAttribute("data-failed");
  btn.setAttribute(ok ? "data-copied" : "data-failed", "");
  if (tip?.classList.contains("tip")) tip.textContent = ok ? "Copied" : "Couldn't copy";
  clearTimeout(copyTimers.get(btn));
  copyTimers.set(btn, setTimeout(() => {
    btn.removeAttribute("data-copied");
    btn.removeAttribute("data-failed");
    if (tip) tip.textContent = "";
  }, 2000));
}

/* ---------- keep / bin ---------- */
async function decide(ref, state) {
  const r = await fetch("api/decide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ref, state }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const it = S.data.items.find((i) => i.ref === ref);
  if (it) it.state = state;
  return it;
}

async function onKeep(btn) {
  const card = btn.closest("article.card");
  const ref = card.dataset.ref;
  const it = S.data.items.find((i) => i.ref === ref);
  const next = it.state === "keep" ? "new" : "keep";
  try {
    await decide(ref, next);
  } catch (e) {
    toast(`Couldn't save that choice for ${ref}. Try again.`);
    return;
  }
  if (S.binned) {
    // Keeping from the bin puts it back in the library.
    const nextRef = neighbourRef(card);
    removeCard(card);
    renderSummary();
    renderTabs();
    focusCard(nextRef);
    toast(`“${it.name}” is back in the library`);
    return;
  }
  // Update the card in place so the demos already playing don't reload.
  // The kept-first order catches up on the next tab change or search.
  card.dataset.state = next;
  btn.setAttribute("aria-pressed", String(next === "keep"));
  $(".badge", card)?.remove();
  $(".name-row", card).insertAdjacentHTML("beforeend", badgeHtml(next));
  announce(next === "keep" ? `${it.name} kept` : `${it.name} no longer kept`);
  renderSummary();
  renderTabs();
}

async function onBin(btn) {
  const card = btn.closest("article.card");
  const ref = card.dataset.ref;
  const it = S.data.items.find((i) => i.ref === ref);
  if (it.state === "bin") return;
  const prev = it.state;
  try {
    await decide(ref, "bin");
  } catch (e) {
    toast(`Couldn't bin ${ref}. Try again.`);
    return;
  }
  const nextRef = neighbourRef(card);
  removeCard(card);
  renderSummary();
  renderTabs();
  focusCard(nextRef);
  toast(`Binned “${it.name}”`, {
    label: "Undo",
    run: async () => {
      await decide(ref, prev === "keep" ? "keep" : "new");
      renderSummary();
      renderTabs();
      renderLibrary();
      focusCard(ref);
      announce(`${it.name} is back`);
    },
    fail: `Undo didn't work for “${it.name}”. Use the Binned filter and press Keep.`,
  });
}

/* Next card in reading order across every category, so binning the last card in one section lands on the next section. */
function neighbourRef(card) {
  const cards = [...document.querySelectorAll("#library article.card")];
  const i = cards.indexOf(card);
  return (cards[i + 1] || cards[i - 1])?.dataset.ref || null;
}

/* Looked up after removal because emptying a section re-renders the grid and replaces every card. */
function focusCard(ref) {
  const c = ref && document.querySelector(`#library article.card[data-ref="${CSS.escape(ref)}"]`);
  const target = (c && (c.querySelector('[data-act="bin"]') || c.querySelector('[data-act="keep"]'))) || $("#q");
  target.focus({ preventScroll: true });
  // nearest + scroll-padding-top keeps the button clear of the sticky header
  target.scrollIntoView({ block: "nearest" });
}

function removeCard(card) {
  stop($("iframe.demo", card));
  near.unobserve(card);
  far.unobserve(card);
  const grid = card.parentElement;
  card.remove();
  const section = grid?.closest(".cat");
  if (section) {
    const n = grid.querySelectorAll("article.card").length;
    $(".count", section).textContent = n;
    if (!n) renderLibrary();
  }
}

/* ---------- toast ---------- */
let toastTimer = null;
function toast(msg, action) {
  const host = $("#toasts");
  host.querySelectorAll(".toast").forEach(closeToast);
  const t = document.createElement("div");
  t.className = "toast";
  const supportsPopover = HTMLElement.prototype.hasOwnProperty("popover");
  if (supportsPopover) t.setAttribute("popover", "manual");
  t.innerHTML = `<p>${esc(msg)}</p>${action ? `<button type="button" class="btn" data-toast="act" aria-keyshortcuts="Control+Z Meta+Z">${esc(action.label)}</button>` : ""}
    <button type="button" class="icon-btn" data-toast="close" aria-label="Close">${ICON.close}</button>`;
  host.append(t);
  if (supportsPopover) t.showPopover(); else requestAnimationFrame(() => t.classList.add("open"));
  announce(action ? `${msg}. Press ${action.label}, or Control Z, within 6 seconds` : msg);

  const arm = () => {
    if (t.dataset.closing) return;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => closeToast(t), 6000);
  };
  const run = async () => {
    toastAction = null;
    closeToast(t);
    try { await action.run(); } catch { toast(action.fail || "That didn't work. Please try again."); }
  };
  toastAction = action ? run : null;
  // Pause while the pointer or focus is on the toast, so it can't vanish mid-read.
  t.addEventListener("pointerenter", () => clearTimeout(toastTimer));
  t.addEventListener("pointerleave", () => { if (!t.contains(document.activeElement)) arm(); });
  t.addEventListener("focusin", () => clearTimeout(toastTimer));
  t.addEventListener("focusout", (e) => { if (!t.contains(e.relatedTarget) && !t.matches(":hover")) arm(); });
  t.addEventListener("click", (e) => {
    const b = e.target.closest("[data-toast]");
    if (!b) return;
    if (b.dataset.toast === "act") run(); else closeToast(t);
  });
  arm();
}
let toastAction = null;
function closeToast(t) {
  if (!t.isConnected || t.dataset.closing) return;
  t.dataset.closing = "1";
  if (toastAction && t.querySelector('[data-toast="act"]')) toastAction = null;
  if (t.matches(":popover-open")) t.hidePopover(); else t.classList.remove("open");
  setTimeout(() => t.remove(), 250);
}

function announce(msg) {
  if (typeof document.ariaNotify === "function") {
    document.ariaNotify(msg);
    return;
  }
  const live = $("#announce");
  live.textContent = "";
  setTimeout(() => { live.textContent = msg; }, 50);
}

/* ---------- events ---------- */
function selectTab(code, focus) {
  S.cat = code;
  history.replaceState(null, "", code === "all" ? location.pathname : `#${encodeURIComponent(code)}`);
  render();
  window.scrollTo({ top: 0 });
  if (focus) $(`#tabs .tab[data-cat="${CSS.escape(code)}"]`)?.focus();
}

function wire() {
  $("#tabs").addEventListener("click", (e) => {
    const t = e.target.closest("button.tab");
    if (t) selectTab(t.dataset.cat, true);
  });

  // Ctrl/Cmd+Z runs Undo while an Undo toast is showing (not while typing).
  document.addEventListener("keydown", (e) => {
    if (!toastAction || e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
    if (e.target.closest("input, textarea, [contenteditable]")) return;
    e.preventDefault();
    toastAction();
  });
  $("#tabs").addEventListener("keydown", (e) => {
    const tabs = [...$("#tabs").querySelectorAll("button.tab")];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j == null) return;
    e.preventDefault();
    selectTab(tabs[j].dataset.cat, true);
  });

  let qTimer;
  $("#q").addEventListener("input", (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => {
      S.q = e.target.value;
      renderTabs();
      if (S.cat === "sources") renderSources(); else renderLibrary();
    }, 120);
  });

  $("#binned").addEventListener("click", () => {
    S.binned = !S.binned;
    if (S.cat === "sources") S.cat = "all";
    render();
  });

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "copy" || act === "fill") copy(b);
    else if (act === "keep") onKeep(b);
    else if (act === "bin") onBin(b);
    else if (act === "reload") {
      const f = $("iframe.demo", b.closest(".card"));
      stop(f);
      start(f);
    } else if (act === "clear-search") {
      $("#q").value = "";
      S.q = "";
      render();
      $("#q").focus();
    } else if (act === "search-all") {
      selectTab("all", true);
    }
  });
}

// Keep scroll-padding-top in step with the sticky header, which wraps on phones.
new ResizeObserver(([e]) => {
  document.documentElement.style.setProperty("--header-h", `${Math.ceil(e.borderBoxSize[0].blockSize)}px`);
}).observe($(".top"));

wire();
load();
