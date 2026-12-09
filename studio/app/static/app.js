/* Ember Studio front end - no build step, no network beyond 127.0.0.1. */
"use strict";

/* ------------------------------------------------------------------ icons */
const ICONS = {
  image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 3v18M17 3v18M3 8h4M3 16h4M17 8h4M17 16h4"/>',
  wand: '<path d="m3 21 11-11"/><path d="m12.5 8.5 3 3"/><path d="M17 3v3M15.5 4.5h3M20 9v2M19 10h2M10 3v2M9 4h2"/>',
  sparkles: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8z"/><path d="M19 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  "sparkle-image": '<rect x="3" y="5" width="16" height="16" rx="3"/><circle cx="8.5" cy="10.5" r="1.6"/><path d="m3 17.5 4-3.5 3 2.5 3.5-3.5L19 18"/><path d="M19.5 1.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  gallery: '<rect x="7" y="7" width="14" height="14" rx="3"/><path d="M3 15V6a3 3 0 0 1 3-3h9"/><path d="m7 18 3.5-3.5 3 3L16 15l5 5"/>',
  pencil: '<path d="M17 3a2.85 2.85 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  star: '<path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 17.1l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>',
  "star-sparkle": '<path d="M11 5.5l2.3 4.6 5 .7-3.6 3.5.9 5-4.6-2.4-4.5 2.4.9-5L3.8 10.8l5-.7z"/><path d="M19.5 1.8v3.4M17.8 3.5h3.4M4 17.5v3M2.5 19h3"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  "chevron-left": '<path d="m15 6-6 6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  nodes: '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M8.5 6h7M7.3 8.3l3.4 7.4M16.7 8.3l-3.4 7.4"/>',
  ratio: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10v4M17 10v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  brush: '<path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/>',
  eraser: '<path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7M5 11l9 9"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16V5a2 2 0 0 1 2-2h11"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5"/>',
  maximize: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
  play: '<path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  upload: '<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  "rotate-ccw": '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  "rotate-cw": '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
  "flip-h": '<path d="M12 3v18"/><path d="M8 7 3 12l5 5zM16 7l5 5-5 5z"/>',
  "flip-v": '<path d="M3 12h18"/><path d="M7 8l5-5 5 5zM7 16l5 5 5-5z"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  chip: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
  disk: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  trash: '<path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
};
function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
}
function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    if (!el.firstElementChild) el.insertAdjacentHTML("afterbegin", icon(el.dataset.icon));
  });
}

/* ------------------------------------------------------------------ utils */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, opts = {}) {
  const init = { method: opts.method || (opts.body !== undefined ? "POST" : "GET"), headers: {} };
  if (opts.body instanceof FormData) init.body = opts.body;
  else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers["Content-Type"] = "application/json"; }
  let res;
  try { res = await fetch(path, init); }
  catch { throw new Error("Lost connection to the Ember engine. Is the app still running?"); }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    let msg = data && data.detail !== undefined ? data.detail : `Request failed (${res.status})`;
    if (Array.isArray(msg)) msg = msg.map((d) => `${(d.loc || []).slice(-1)[0] || "value"}: ${d.msg}`).join("; ");
    throw new Error(String(msg));
  }
  return data;
}

function toast(message, kind = "info", opts = {}) {
  const box = document.createElement("div");
  box.className = `toast ${kind}`;
  box.setAttribute("role", kind === "error" ? "alert" : "status");
  box.innerHTML = `<p>${esc(message)}</p>${opts.action ? `<button type="button" class="act">${esc(opts.action.label)}</button>` : ""}<button type="button" class="close" aria-label="Dismiss">&times;</button>`;
  const kill = () => { box.remove(); };
  box.querySelector(".close").onclick = kill;
  if (opts.action) box.querySelector(".act").onclick = () => { opts.action.run(); kill(); };
  $("#toasts").append(box);
  while ($("#toasts").children.length > 4) $("#toasts").firstElementChild.remove();
  setTimeout(kill, opts.timeout || (kind === "error" ? 9000 : 4200));
}

function setRangeFill(input) {
  const min = +input.min || 0, max = +input.max || 100;
  input.style.setProperty("--fill", `${((+input.value - min) / (max - min)) * 100}%`);
}

function mediaUrl(item) { return `/media/${encodeURIComponent(item.file)}`; }
function thumbUrl(item) { return item.thumb ? `/thumbs/${encodeURIComponent(item.thumb)}` : mediaUrl(item); }
function isVideoFile(item) { return /\.(mp4|webm|mov)$/i.test(item.file); }
const SOURCE_LABEL = { t2i: "Image", edit: "AI edit", upscale: "Upscaled", edited: "Edited", upload: "Imported", video: "Video" };

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
  document.body.append(ta); ta.select();
  try { document.execCommand("copy"); } finally { ta.remove(); }
  return Promise.resolve();
}

function download(item) {
  const a = document.createElement("a");
  a.href = mediaUrl(item);
  a.download = `ember-${item.id}.${item.file.split(".").pop()}`;
  document.body.append(a); a.click(); a.remove();
}

/* ------------------------------------------------------------------ state */
const STORE_KEY = "ember.ui.v1";
const state = {
  view: "studio", mode: "image", tool: "edit",
  style: "none", quality: "standard", aspect: "1:1", count: 1,
  slots: { videoStart: null, editSource: null, editRef: null, upSource: null },
  forms: {},
  meta: { styles: [], aspects: {} },
  settings: {}, status: null, setup: null,
  gallery: [], presets: [],
  current: null, compare: null,
  jobs: new Map(), focusJob: null, polling: false,
  libFilter: "", libQuery: "",
  lastPrompt: {},
};

function persist() {
  const forms = {};
  $$("form.mode, form.tool").forEach((f) => { forms[f.dataset.mode || f.dataset.tool] = formValues(f); });
  const slots = {};
  for (const [k, v] of Object.entries(state.slots)) slots[k] = v ? v.id : null;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ view: state.view, mode: state.mode, tool: state.tool, style: state.style, quality: state.quality, aspect: state.aspect, count: state.count, forms, slots, current: state.current?.id }));
  } catch { /* storage full or disabled */ }
}
function restore() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); } catch { return {}; }
}

function formValues(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.type === "file" || el.type === "submit" || el.type === "button") continue;
    if (el.type === "radio") { if (el.checked) out[el.name] = el.value; }
    else if (el.type === "checkbox") out[el.name] = el.checked;
    else out[el.name] = el.value;
  }
  return out;
}
function applyValues(form, values) {
  if (!values) return;
  for (const el of form.elements) {
    if (!el.name || !(el.name in values)) continue;
    if (el.type === "radio") el.checked = String(values[el.name]) === el.value;
    else if (el.type === "checkbox") el.checked = !!values[el.name];
    else if (el.type !== "file") el.value = values[el.name];
  }
  form.querySelectorAll("textarea").forEach(updateCounter);
  form.querySelectorAll('input[type="range"]').forEach(setRangeFill);
}

/* ------------------------------------------------------------------ navigation */
function setView(view, { focus = false } = {}) {
  if (!$(`.view[data-view="${view}"]`)) view = "studio";
  state.view = view;
  $$(".view").forEach((v) => { v.hidden = v.dataset.view !== view; });
  $$(".rail-btn").forEach((b) => { if (b.dataset.view === view) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  $$(".tab").forEach((t) => t.setAttribute("aria-selected", String(view === "studio" && t.dataset.mode === state.mode)));
  if (view === "library") renderLibrary();
  if (view === "collections") renderCollections();
  if (view === "settings") { loadSettings(); Remote.load(); }
  if (view === "setup") Setup.load();
  if (view === "editor") Editor.fit();
  if (focus) $("#main").focus({ preventScroll: true });
  persist();
}

function setMode(mode) {
  state.mode = mode;
  $$(".mode").forEach((m) => { m.hidden = m.dataset.mode !== mode; });
  $("#panel").setAttribute("aria-labelledby", `tab-${mode}`);
  if (state.view !== "studio") setView("studio");
  $$(".tab").forEach((t) => t.setAttribute("aria-selected", String(t.dataset.mode === mode)));
  state.compare = null;
  renderStage();
  persist();
}

function setTool(tool) {
  state.tool = tool;
  $$(".tool").forEach((t) => { t.hidden = t.dataset.tool !== tool; });
  $$(".tool-seg > button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tool === tool)));
  state.compare = null;
  renderStage();
  persist();
}

/* ------------------------------------------------------------------ engine status */
async function refreshStatus() {
  try {
    const s = await api("/api/status");
    state.status = s;
    const pill = $("#enginePill");
    pill.classList.remove("ok", "bad", "demo");
    let label;
    if (s.engine === "demo") { pill.classList.add("demo"); label = "Demo mode"; }
    else if (s.comfy.ok) { pill.classList.add("ok"); label = s.comfy.device ? `ComfyUI · ${shortDevice(s.comfy.device)}` : "ComfyUI connected"; }
    else if (s.services && s.services.comfy === "starting") { pill.classList.add("demo"); label = "ComfyUI starting..."; }
    else if (s.setup && !s.setup.configured) { pill.classList.add("bad"); label = "Not set up"; }
    else { pill.classList.add("bad"); label = "ComfyUI offline"; }
    pill.querySelector(".label").textContent = label;
    pill.title = s.engine === "comfyui" && !s.comfy.ok ? (s.setup && !s.setup.configured ? "Open Setup to download and install the models" : s.comfy.error) : `${label} - open Settings`;
    document.body.classList.toggle("phone", !!s.phone);
    if (s.phone && ["setup", "settings"].includes(state.view)) setView("studio");
    $("#setupDot").hidden = s.phone || !(s.setup && (s.setup.status === "running" || (s.engine === "comfyui" && !s.comfy.ok && !s.setup.configured)));
    $$('[data-bind="version"]').forEach((e) => (e.textContent = `v${s.version}`));
    $$('[data-bind="dataDir"]').forEach((e) => (e.textContent = s.data_dir));
    renderStatusTile();
    $('[data-bind="upHint"]').textContent = s.engine === "demo"
      ? "Demo mode: both methods use the fast local resize."
      : "AI uses an ESRGAN model in ComfyUI (adds real detail). Fast is an instant sharp resize on this PC.";
    return s;
  } catch (e) {
    $("#enginePill").className = "engine-pill bad";
    $("#enginePill .label").textContent = "Engine stopped";
    return null;
  }
}
function shortDevice(name) {
  return String(name).replace(/^cuda:\d+\s*/, "").replace(/NVIDIA GeForce\s*/i, "").replace(/\s*:.*$/, "").slice(0, 28);
}

/* ------------------------------------------------------------------ image panel */
function styleById(id) { return state.meta.styles.find((s) => s.id === id) || state.meta.styles[0] || { id: "none", name: "No style", colors: ["#333", "#222"] }; }
function renderImageRows() {
  const st = styleById(state.style);
  $('[data-bind="styleName"]').textContent = st.name;
  $(".style-thumb").style.background = `linear-gradient(135deg, ${st.colors[0]}, ${st.colors[1]})`;
  $('[data-bind="qualityName"]').textContent = state.quality === "turbo" ? "Turbo · 4-8 steps" : "Standard · best quality";
  $('[data-bind="formatName"]').textContent = `${state.aspect} · ${state.count} image${state.count > 1 ? "s" : ""}`;
  const detail = +$("#imgDetail").value;
  $('[data-bind="detailSteps"]').textContent = state.quality === "turbo" ? "Turbo: fixed steps" : `${Math.round(20 + 30 * detail / 100)} steps`;
}

function pickStyle() {
  const body = `<div class="style-grid" role="radiogroup" aria-label="Style">${state.meta.styles.map((s) => `
    <button type="button" class="style-opt" role="radio" aria-checked="${s.id === state.style}" data-id="${s.id}">
      <span class="sw" style="background:linear-gradient(135deg,${s.colors[0]},${s.colors[1]})"></span>${esc(s.name)}</button>`).join("")}</div>`;
  Modal.open({ title: "Choose a style", body, cls: "" });
  $$("#modalBody .style-opt").forEach((b) => b.addEventListener("click", () => {
    state.style = b.dataset.id; renderImageRows(); persist(); Modal.close();
  }));
}

function pickModel() {
  const model = state.setup?.models?.find((m) => m.key === "image_model")?.picked || state.settings.image_model || "Auto";
  const body = `<div class="opt-list" role="radiogroup" aria-label="Quality">
    <button type="button" class="opt" role="radio" data-q="standard" aria-checked="${state.quality === "standard"}">${icon("star")}<span><b>Standard</b><small>20-50 steps (Image detail slider), CFG 5. Best quality.</small></span></button>
    <button type="button" class="opt" role="radio" data-q="turbo" aria-checked="${state.quality === "turbo"}">${icon("sparkles")}<span><b>Turbo</b><small>4 or 8 steps with the Omni Turbo LoRA, CFG 1. Several times faster.</small></span></button>
  </div>
  <p class="hint" style="margin-top:14px">${icon("nodes")}<span>Model file: <b>${esc(model)}</b>. Change files in Settings &rsaquo; Models.</span></p>`;
  Modal.open({ title: "Model", body, cls: "narrow", foot: `<button type="button" class="btn ghost sm" data-goto="settings">Open settings</button>` });
  $$("#modalBody .opt").forEach((b) => b.addEventListener("click", () => {
    state.quality = b.dataset.q; renderImageRows(); persist(); Modal.close();
  }));
}

function pickFormat() {
  const asp = state.meta.aspects;
  const body = `<h3 class="sub-head">Aspect ratio</h3><div class="aspect-grid" role="radiogroup" aria-label="Aspect ratio">${Object.entries(asp).map(([k, [w, h]]) => {
    const s = 34 / Math.max(w, h);
    return `<button type="button" class="aspect" role="radio" data-a="${k}" aria-checked="${k === state.aspect}"><i style="width:${Math.round(w * s)}px;height:${Math.round(h * s)}px"></i>${k}<small>${w}&times;${h}</small></button>`;
  }).join("")}</div>
  <h3 class="sub-head">Number of images</h3>
  <div class="seg" role="radiogroup" aria-label="Number of images">${[1, 2, 3, 4].map((n) => `<label><input type="radio" name="cnt" value="${n}" ${n === state.count ? "checked" : ""}><span>${n}</span></label>`).join("")}</div>`;
  Modal.open({ title: "Format", body, cls: "narrow", foot: `<button type="button" class="btn primary sm" data-action="modal-close">Done</button>` });
  $$("#modalBody .aspect").forEach((b) => b.addEventListener("click", () => {
    state.aspect = b.dataset.a;
    $$("#modalBody .aspect").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    renderImageRows(); persist();
  }));
  $$('#modalBody input[name="cnt"]').forEach((r) => r.addEventListener("change", () => { state.count = +r.value; renderImageRows(); persist(); }));
}

/* ------------------------------------------------------------------ prompt helpers */
function updateCounter(ta) {
  const c = ta.closest(".prompt-card")?.querySelector(".counter");
  if (c) c.textContent = ta.value.length ? `${ta.value.length}/${ta.maxLength}` : "";
}

async function enhanceNow(btn) {
  const ta = document.getElementById(btn.dataset.target);
  const text = ta.value.trim();
  if (!text) { toast("Write a prompt first, then enhance it.", "warn"); ta.focus(); return; }
  btn.disabled = true; btn.classList.add("spin");
  try {
    const style = btn.dataset.kind === "image" ? styleById(state.style) : null;
    const r = await api("/api/enhance", { body: { prompt: text, mode: btn.dataset.kind, style: style && style.id !== "none" ? style.name : "" } });
    state.lastPrompt[ta.id] = ta.value;
    ta.value = r.prompt; updateCounter(ta); persist();
    const rev = ta.closest(".prompt-card").querySelector(".revert-row");
    if (rev) rev.hidden = false;
    toast(r.source === "llm" ? "Prompt enhanced by your local LLM." : (r.note || "Prompt enhanced (offline enhancer)."), r.source === "llm" ? "ok" : "warn");
  } catch (e) { toast(e.message, "error"); }
  finally { btn.disabled = false; btn.classList.remove("spin"); }
}

/* ------------------------------------------------------------------ source slots */
const SLOT_TITLES = { videoStart: "Choose a start image", editSource: "Choose an image to edit", editRef: "Choose a second reference", upSource: "Choose an image to upscale" };
function renderSlot(name) {
  const el = $(`.source-slot[data-slot="${name}"]`);
  if (!el) return;
  const item = state.slots[name];
  const label = el.dataset.label || (el.dataset.label = el.querySelector(".slot-label").innerHTML);
  el.innerHTML = item
    ? `<img class="slot-thumb" src="${thumbUrl(item)}" alt=""><div class="slot-info"><span class="slot-label">${label}</span><span class="muted small">${item.width || "?"}&times;${item.height || "?"} &middot; ${esc(SOURCE_LABEL[item.source] || "Image")}</span><div class="slot-actions"><button type="button" class="btn ghost" data-slot-act="pick">Change</button><button type="button" class="btn ghost" data-slot-act="clear">Remove</button></div></div>`
    : `<div class="slot-thumb" style="display:grid;place-items:center">${icon("image")}</div><div class="slot-info"><span class="slot-label">${label}</span><div class="slot-actions"><button type="button" class="btn ghost" data-slot-act="pick">Library</button><label class="btn ghost upload-btn">Upload<input type="file" accept="image/*" hidden data-slot-file></label>${state.current && state.current.kind === "image" ? '<button type="button" class="btn ghost" data-slot-act="current">Use preview</button>' : ""}</div></div>`;
}
function setSlot(name, item) {
  state.slots[name] = item;
  renderSlot(name);
  if (name === "editSource") { Mask.load(item); }
  renderStage();
  persist();
}
function renderAllSlots() { Object.keys(state.slots).forEach(renderSlot); }

function pickFromLibrary(title, onPick, { imagesOnly = true } = {}) {
  const items = state.gallery.filter((i) => !imagesOnly || i.kind === "image");
  const body = items.length
    ? `<div class="pick-grid" role="list">${items.map((i) => `<button type="button" class="thumb" role="listitem" data-id="${i.id}" aria-label="${esc(i.prompt || SOURCE_LABEL[i.source] || "image")}"><img loading="lazy" src="${thumbUrl(i)}" alt=""></button>`).join("")}</div>`
    : `<div class="lib-empty" style="padding:30px">${icon("gallery")}<p class="empty-title">No images yet</p><p class="empty-sub">Generate or upload an image first.</p></div>`;
  Modal.open({ title, body, cls: "wide", foot: `<label class="btn ghost sm upload-btn">${icon("upload")}Upload from PC<input type="file" accept="image/*" hidden id="pickUpload"></label>` });
  $$("#modalBody .thumb").forEach((b) => b.addEventListener("click", () => { Modal.close(); onPick(state.gallery.find((i) => i.id === b.dataset.id)); }));
  $("#pickUpload").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const item = await uploadFile(f); if (item) { Modal.close(); onPick(item); }
  });
}

async function uploadFile(file) {
  if (!file.type.startsWith("image/")) { toast(`${file.name} is not an image.`, "error"); return null; }
  if (file.size > 40 * 1024 * 1024) { toast(`${file.name} is larger than 40 MB.`, "error"); return null; }
  const fd = new FormData(); fd.append("file", file);
  try {
    const item = await api("/api/upload", { body: fd });
    state.gallery.unshift(item); renderRecent();
    if (state.view === "library") renderLibrary();
    return item;
  } catch (e) { toast(`${file.name}: ${e.message}`, "error"); return null; }
}

/* ------------------------------------------------------------------ submit */
function buildRequest(kind) {
  if (kind === "image") {
    const v = formValues($("form.mode-image"));
    return ["/api/generate/image", {
      prompt: v.prompt, negative: v.negative, style: state.style, aspect: state.aspect, count: state.count,
      quality: state.quality, detail: +v.detail, enhance: v.enhance, seed: parseSeed(v.seed), cfg: v.cfg ? +v.cfg : 0,
    }];
  }
  if (kind === "video") {
    const v = formValues($("form.mode-video"));
    return ["/api/generate/video", {
      prompt: v.prompt, negative: v.negative, image_id: state.slots.videoStart?.id || "", duration: +v.duration,
      orientation: v.orientation, steps: +v.steps, seed: parseSeed(v.seed), enhance: v.enhance,
    }];
  }
  if (kind === "edit") {
    const v = formValues($("form.tool-edit"));
    const body = { image_id: state.slots.editSource?.id || "", ref_id: state.slots.editRef?.id || "", prompt: v.prompt, quality: v.quality, enhance: v.enhance };
    if (v.useMask) {
      if (!Mask.hasPaint()) throw new Error("Paint the area to change on the preview, or turn off “Only change a painted area”.");
      body.mask = Mask.dataUrl();
    }
    return ["/api/edit", body];
  }
  if (kind === "upscale") {
    const v = formValues($("form.tool-upscale"));
    return ["/api/upscale", { image_id: state.slots.upSource?.id || "", scale: +v.scale, method: v.method }];
  }
  throw new Error("unknown job");
}
function parseSeed(v) {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 && n <= 2147483647 ? n : -1;
}

function validate(kind) {
  const need = (cond, msg, focusEl) => { if (!cond) { if (focusEl) focusEl.focus(); throw new Error(msg); } };
  if (kind === "image") need($("#imgPrompt").value.trim() || state.style !== "none", "Write a prompt first.", $("#imgPrompt"));
  if (kind === "video") need($("#vidPrompt").value.trim(), "Describe the video first.", $("#vidPrompt"));
  if (kind === "edit") {
    need(state.slots.editSource, "Choose the image to edit first.");
    need($("#editPrompt").value.trim(), "Describe what should change.", $("#editPrompt"));
  }
  if (kind === "upscale") need(state.slots.upSource, "Choose an image to upscale first.");
  if (kind === "image") {
    const seed = $('form.mode-image [name="seed"]');
    const n = Number(seed.value);
    const bad = seed.value !== "" && (!Number.isInteger(n) || n < -1 || n > 2147483647);
    seed.setAttribute("aria-invalid", String(bad));
    need(!bad, "Seed must be a whole number from -1 to 2147483647.", seed);
  }
}

async function submitJob(kind, btn) {
  try {
    validate(kind);
    const [path, body] = buildRequest(kind);
    btn && (btn.disabled = true);
    const job = await api(path, { body });
    $$("#toasts .toast.error").forEach((t) => t.remove()); // the problem is fixed now
    job._source = kind === "edit" ? state.slots.editSource : kind === "upscale" ? state.slots.upSource : null;
    state.jobs.set(job.id, job);
    state.focusJob = job.id;
    state.compare = null;
    renderStage(); renderStatusTile(); updateGenerateButtons();
    pollJobs();
    persist();
    // One-column layout (phones): the result is below the form, so show it.
    if (matchMedia("(max-width: 900px)").matches) $("#preview").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (e) {
    const onPhone = state.status && state.status.phone;
    if (onPhone) { toast(e.message, "error"); return; }
    toast(e.message, "error", /ComfyUI|model|Settings/i.test(e.message) ? { action: { label: "Settings", run: () => setView("settings") } } : {});
  } finally { btn && (btn.disabled = false); }
}

function activeJobs() { return [...state.jobs.values()].filter((j) => j.status === "queued" || j.status === "running"); }

function updateGenerateButtons() {
  const busy = activeJobs().length > 0;
  $$(".generate").forEach((b) => {
    const label = b.querySelector(".btn-label");
    const base = { image: "Generate", video: "Generate video", edit: "Apply edit", upscale: "Upscale" }[b.dataset.kind];
    label.textContent = busy ? `${base} (queue)` : base;
    b.classList.toggle("busy", busy);
  });
}

async function pollJobs() {
  if (state.polling) return;
  state.polling = true;
  try {
    while (activeJobs().length) {
      await sleep(700);
      let list;
      try { list = await api("/api/jobs"); } catch { await sleep(1500); continue; }
      for (const fresh of list) {
        const old = state.jobs.get(fresh.id);
        if (!old) continue;
        const wasActive = old.status === "queued" || old.status === "running";
        fresh._source = old._source;
        state.jobs.set(fresh.id, fresh);
        if (wasActive && !(fresh.status === "queued" || fresh.status === "running")) jobFinished(fresh);
      }
      // a job the server forgot (restart) - stop waiting for it
      for (const j of activeJobs()) if (!list.find((f) => f.id === j.id)) { j.status = "error"; j.error = "The engine restarted; the job was lost."; jobFinished(j); }
      renderStatusTile(); renderBusy();
    }
  } finally {
    state.polling = false;
    renderStatusTile(); renderBusy(); updateGenerateButtons();
  }
}

function jobFinished(job) {
  if (job.status === "done") {
    for (const item of [...job.results].reverse()) if (!state.gallery.find((g) => g.id === item.id)) state.gallery.unshift(item);
    const first = job.results[0];
    if (job.note) toast(job.note, "warn");
    if (first) {
      if ((job.kind === "edit" || job.kind === "upscale") && job._source && state.view === "studio" && state.mode === "tools") {
        state.current = first;
        state.compare = { before: job._source, after: first };
      } else state.current = first;
      toast(job.kind === "image" ? `${job.results.length} image${job.results.length > 1 ? "s" : ""} ready` : job.kind === "video" ? "Video ready" : job.kind === "edit" ? "Edit applied" : "Upscaled", "ok");
    }
    renderRecent(); renderStage(); renderAllSlots();
    if (state.view === "library") renderLibrary();
  } else if (job.status === "error") {
    toast(job.error || "The job failed.", "error", /ComfyUI|model|Settings|Demo/i.test(job.error) ? { action: { label: "Settings", run: () => setView("settings") } } : {});
  } else if (job.status === "cancelled") toast("Cancelled", "warn");
  updateGenerateButtons();
  persist();
}

/* ------------------------------------------------------------------ status tile + busy overlay */
function renderStatusTile() {
  const tile = $("#statusTile");
  const active = activeJobs();
  const text = tile.querySelector(".status-text"), sub = tile.querySelector(".status-sub"), bar = tile.querySelector(".status-bar");
  tile.classList.toggle("busy", active.length > 0);
  if (active.length) {
    const running = active.find((j) => j.status === "running") || active[0];
    text.textContent = running.status === "running" ? "Generating..." : "Queued";
    sub.textContent = `${running.stage}${active.length > 1 ? ` · ${active.length - 1} more in queue` : ""}`;
    bar.hidden = false; bar.firstElementChild.style.width = `${Math.round(running.progress * 100)}%`;
    return;
  }
  bar.hidden = true;
  const s = state.status;
  if (s && s.engine === "comfyui" && !s.comfy.ok) { text.textContent = "ComfyUI offline"; sub.textContent = "Start ComfyUI or use Demo mode"; }
  else if (s && s.engine === "demo") { text.textContent = "Ready (demo)"; sub.textContent = "Placeholder art - no GPU used"; }
  else { text.textContent = "Ready"; sub.textContent = state.gallery.length ? `${state.gallery.length} item${state.gallery.length > 1 ? "s" : ""} in library` : "Everything runs on this PC"; }
}

let previewRev = {};
function renderBusy() {
  const job = state.focusJob && state.jobs.get(state.focusJob);
  const busy = $("#previewBusy");
  const active = job && (job.status === "queued" || job.status === "running");
  busy.hidden = !active || state.view !== "studio";
  if (!active) return;
  $("#previewEmpty").hidden = true;
  busy.querySelector(".busy-stage").textContent = job.status === "queued" ? "Waiting in queue" : job.stage;
  busy.querySelector(".busy-pct").textContent = `${Math.round(job.progress * 100)}%`;
  if (job.preview && previewRev[job.id] !== job.preview) {
    previewRev[job.id] = job.preview;
    const media = $("#previewMedia");
    media.className = "preview-media";
    media.innerHTML = `<img alt="Live preview" src="/api/jobs/${job.id}/preview?r=${job.preview}">`;
    busy.classList.add("has-preview");
    $("#previewFoot").hidden = true; $("#previewActions").hidden = true;
  } else if (!job.preview) busy.classList.remove("has-preview");
}

/* ------------------------------------------------------------------ preview stage */
function renderStage() {
  const media = $("#previewMedia"), fig = $("#preview");
  // A fresh before/after result wins over the mask layer until the user paints again.
  const cmp = state.compare && state.mode === "tools" ? state.compare : null;
  const editMask = !cmp && state.mode === "tools" && state.tool === "edit" && $("#useMask").checked && state.slots.editSource;
  $("#maskLayer").hidden = !editMask;
  $("#compare").hidden = true;
  let item = state.current;
  if (state.mode === "tools" && !cmp) {
    const src = state.tool === "edit" ? state.slots.editSource : state.tool === "upscale" ? state.slots.upSource : null;
    if (src) item = src;
  }
  if (editMask) item = state.slots.editSource;
  fig.classList.toggle("video", !!item && item.kind === "video");
  if (cmp) {
    const c = $("#compare");
    c.hidden = false;
    c.querySelector(".cmp-before").src = mediaUrl(cmp.before);
    c.querySelector(".cmp-after").src = mediaUrl(cmp.after);
    c.style.setProperty("--pos", `${c.querySelector(".cmp-range").value}%`);
    item = cmp.after;
  }
  $("#previewEmpty").hidden = !!item;
  if (!item) { media.innerHTML = ""; $("#previewFoot").hidden = true; $("#previewActions").hidden = true; renderBusy(); return; }
  if (!cmp && !editMask) {
    const url = mediaUrl(item);
    if (media.dataset.src !== url || !media.firstChild || media.querySelector('img[alt="Live preview"]')) {
      media.dataset.src = url;
      media.className = "preview-media";
      media.innerHTML = `<div class="bg" style="background-image:url('${thumbUrl(item)}')"></div>` + (isVideoFile(item)
        ? `<video src="${url}" controls loop autoplay muted playsinline></video>`
        : `<img src="${url}" alt="${esc(item.prompt || "Generated image")}">`);
    }
  } else { media.innerHTML = ""; media.dataset.src = ""; }
  $("#previewActions").hidden = !!editMask;
  $('[data-act="favorite"]').setAttribute("aria-pressed", String(!!item.favorite));
  const chips = [];
  if (item.aspect) chips.push(item.aspect); else if (item.width) chips.push(`${item.width}×${item.height}`);
  if (item.style && item.style !== "none") chips.push(styleById(item.style).name);
  chips.push(SOURCE_LABEL[item.source] || "Image");
  if (item.quality === "turbo") chips.push("Turbo");
  if (item.scale) chips.push(`${item.scale}×`);
  $("#previewChips").innerHTML = chips.map((c) => `<span>${esc(c)}</span>`).join("");
  const cap = $("#previewCaption");
  cap.textContent = item.user_prompt || item.prompt || item.title || "";
  cap.title = item.prompt || "";
  $("#previewFoot").hidden = editMask || !(chips.length || cap.textContent);
  renderBusy();
  $$(".thumb[data-id]", $("#recent")).forEach((t) => t.setAttribute("aria-current", String(t.dataset.id === item.id)));
}

function shownItem() {
  if (state.compare && state.mode === "tools") return state.compare.after;
  if (state.mode === "tools") {
    const src = state.tool === "edit" ? state.slots.editSource : state.tool === "upscale" ? state.slots.upSource : null;
    if (src) return src;
  }
  return state.current;
}

async function itemAction(act, item) {
  if (!item) return;
  switch (act) {
    case "favorite": {
      try {
        const upd = await api(`/api/gallery/${item.id}`, { method: "PATCH", body: { favorite: !item.favorite } });
        syncItem(upd);
        toast(upd.favorite ? "Added to favorites" : "Removed from favorites", "ok");
      } catch (e) { toast(e.message, "error"); }
      break;
    }
    case "download": download(item); break;
    case "copy": await copyText(item.prompt || ""); toast("Prompt copied", "ok"); break;
    case "reuse": reuse(item); break;
    case "ai-edit": setSlot("editSource", item); setMode("tools"); setTool("edit"); $("#editPrompt").focus(); break;
    case "editor": setView("editor"); Editor.open(item); break;
    case "upscale": setSlot("upSource", item); setMode("tools"); setTool("upscale"); break;
    case "animate": setSlot("videoStart", item); setMode("video"); if (!$("#vidPrompt").value && item.prompt) $("#vidPrompt").value = item.prompt; updateCounter($("#vidPrompt")); $("#vidPrompt").focus(); break;
    case "delete": {
      const ok = await Modal.confirm("Delete this item?", "The file is removed from the StudioData folder. This cannot be undone.", "Delete");
      if (!ok) return;
      try {
        await api(`/api/gallery/${item.id}`, { method: "DELETE" });
        state.gallery = state.gallery.filter((g) => g.id !== item.id);
        for (const k of Object.keys(state.slots)) if (state.slots[k]?.id === item.id) setSlot(k, null);
        if (state.current?.id === item.id) state.current = state.gallery[0] || null;
        if (state.compare && (state.compare.after.id === item.id || state.compare.before.id === item.id)) state.compare = null;
        renderRecent(); renderStage(); renderLibrary(); renderCollections();
        toast("Deleted", "ok");
        return true;
      } catch (e) { toast(e.message, "error"); }
      break;
    }
  }
}

function syncItem(upd) {
  const idx = state.gallery.findIndex((g) => g.id === upd.id);
  if (idx >= 0) state.gallery[idx] = upd;
  if (state.current?.id === upd.id) state.current = upd;
  for (const k of Object.keys(state.slots)) if (state.slots[k]?.id === upd.id) state.slots[k] = upd;
  if (state.compare?.after.id === upd.id) state.compare.after = upd;
  renderStage(); renderRecent();
  if (state.view === "library") renderLibrary();
  if (state.view === "collections") renderCollections();
}

function reuse(item) {
  if (item.source === "video") {
    setMode("video");
    $("#vidPrompt").value = item.user_prompt || item.prompt || ""; updateCounter($("#vidPrompt"));
    toast("Prompt loaded into Video", "ok");
    return;
  }
  setMode("image");
  const f = $("form.mode-image");
  $("#imgPrompt").value = item.user_prompt || item.prompt || "";
  if (item.style) state.style = item.style;
  if (item.aspect && state.meta.aspects[item.aspect]) state.aspect = item.aspect;
  if (item.quality) state.quality = item.quality;
  if (Number.isFinite(item.detail)) f.detail.value = item.detail;
  if (Number.isFinite(item.seed)) f.seed.value = item.seed;
  f.negative.value = item.negative || "";
  setRangeFill(f.detail); updateCounter($("#imgPrompt")); renderImageRows(); persist();
  toast("Prompt and settings loaded (seed kept - set -1 for a new one)", "ok");
}

/* ------------------------------------------------------------------ recent / library */
function thumbHtml(i, extra = "") {
  const vid = i.kind === "video";
  const inner = vid && !i.thumb ? `<video src="${mediaUrl(i)}#t=0.5" preload="metadata" muted></video>` : `<img loading="lazy" src="${thumbUrl(i)}" alt="">`;
  return `<button type="button" class="thumb" data-id="${i.id}" ${extra} aria-label="${esc((SOURCE_LABEL[i.source] || "Item") + (i.prompt ? ": " + i.prompt.slice(0, 80) : ""))}">${inner}${vid ? `<span class="badge">${icon("play")}Video</span>` : i.source && i.source !== "t2i" ? `<span class="badge">${esc(SOURCE_LABEL[i.source] || "")}</span>` : ""}${i.favorite ? `<span class="fav">${icon("star")}</span>` : ""}</button>`;
}
function renderRecent() {
  const box = $("#recent");
  const items = state.gallery.slice(0, 3);
  let html = items.map((i) => thumbHtml(i)).join("");
  for (let n = items.length; n < 3; n++) html += `<div class="thumb placeholder" aria-hidden="true">${n === 0 && !items.length ? "No images yet" : ""}</div>`;
  box.innerHTML = html;
  $$(".thumb[data-id]", box).forEach((t) => t.addEventListener("click", () => {
    state.current = state.gallery.find((g) => g.id === t.dataset.id); state.compare = null;
    if (state.mode === "tools") setMode("image"); else renderStage();
    persist();
  }));
  $('[data-bind="presetCount"]').textContent = state.presets.length;
  const imgs = state.gallery.filter((g) => g.kind === "image").slice(0, 3);
  $$(".cc-img").forEach((el, i) => { el.style.backgroundImage = imgs[i] ? `url('${thumbUrl(imgs[i])}')` : ""; });
  renderStatusTile();
}

function libraryItems() {
  const f = state.libFilter, q = state.libQuery.toLowerCase();
  return state.gallery.filter((i) => {
    if (f === "image" && i.kind !== "image") return false;
    if (f === "video" && i.kind !== "video") return false;
    if (["edit", "edited", "upscale"].includes(f) && i.source !== f) return false;
    if (f === "fav" && !i.favorite) return false;
    return !q || (i.prompt || "").toLowerCase().includes(q) || (i.title || "").toLowerCase().includes(q);
  });
}
function renderLibrary() {
  const items = libraryItems();
  $("#libGrid").innerHTML = items.map((i) => thumbHtml(i, 'role="listitem"')).join("");
  $("#libEmpty").hidden = items.length > 0;
  if (!items.length && state.gallery.length) {
    $("#libEmpty .empty-title").textContent = "No matches";
    $("#libEmpty .empty-sub").textContent = "Try another filter or search.";
  } else {
    $("#libEmpty .empty-title").textContent = "Nothing here yet";
    $("#libEmpty .empty-sub").textContent = "Generated, edited and imported images are saved here, in the StudioData folder next to the app.";
  }
  $$("#libGrid .thumb").forEach((t) => t.addEventListener("click", () => openLightbox(t.dataset.id, libraryItems)));
}

function openLightbox(id, listFn) {
  const list = listFn();
  let idx = list.findIndex((i) => i.id === id);
  if (idx < 0) return;
  const draw = () => {
    const i = list[idx];
    const vid = isVideoFile(i);
    const rows = [
      ["Type", SOURCE_LABEL[i.source] || i.kind], ["Size", i.width ? `${i.width}×${i.height}` : "-"],
      i.style && i.style !== "none" ? ["Style", styleById(i.style).name] : null, Number.isFinite(i.seed) ? ["Seed", i.seed] : null,
      i.steps ? ["Steps", i.steps] : null, i.model ? ["Model", i.model] : null, ["Created", new Date(i.created * 1000).toLocaleString()],
    ].filter(Boolean);
    Modal.open({
      title: SOURCE_LABEL[i.source] || "Item", cls: "wide",
      body: `<div class="lightbox"><div class="lb-media">${vid ? `<video src="${mediaUrl(i)}" controls autoplay loop muted playsinline></video>` : `<img src="${mediaUrl(i)}" alt="${esc(i.prompt || "")}">`}</div>
        <div class="lb-meta">${i.prompt ? `<div class="lb-prompt">${esc(i.prompt)}</div>` : ""}
        <dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
        <div class="btn-row">${[["favorite", i.favorite ? "Unfavorite" : "Favorite", "star"], ["download", "Download", "download"], ["copy", "Copy prompt", "copy"], ["reuse", "Reuse", "refresh"]].map(([a, l, ic]) => `<button type="button" class="btn ghost sm" data-lb="${a}">${icon(ic)}${l}</button>`).join("")}</div>
        ${i.kind === "image" ? `<div class="btn-row">${[["ai-edit", "AI edit", "wand"], ["editor", "Editor", "pencil"], ["upscale", "Upscale", "maximize"], ["animate", "Animate", "play"]].map(([a, l, ic]) => `<button type="button" class="btn ghost sm" data-lb="${a}">${icon(ic)}${l}</button>`).join("")}</div>` : ""}
        <div class="btn-row"><button type="button" class="btn ghost sm" data-lb="show">Show in Studio</button><button type="button" class="btn danger sm" data-lb="delete">${icon("trash")}Delete</button></div></div></div>`,
      foot: `<span class="muted small" style="margin-right:auto">${idx + 1} / ${list.length} &middot; use &larr; &rarr;</span><div class="lb-nav"><button type="button" class="icon-btn" data-lb="prev" aria-label="Previous" ${idx === 0 ? "disabled" : ""}>${icon("chevron-left")}</button><button type="button" class="icon-btn" data-lb="next" aria-label="Next" ${idx >= list.length - 1 ? "disabled" : ""}>${icon("chevron")}</button></div>`,
      onKey: (e) => {
        if (e.key === "ArrowLeft" && idx > 0) { idx--; draw(); }
        else if (e.key === "ArrowRight" && idx < list.length - 1) { idx++; draw(); }
      },
    });
    $$("[data-lb]", $("#modal")).forEach((b) => b.addEventListener("click", async () => {
      const a = b.dataset.lb;
      if (a === "prev") { idx--; draw(); return; }
      if (a === "next") { idx++; draw(); return; }
      if (a === "show") { Modal.close(); state.current = i; state.compare = null; setMode("image"); setView("studio"); return; }
      if (["ai-edit", "editor", "upscale", "animate", "reuse"].includes(a)) { Modal.close(); setView("studio"); await itemAction(a, i); return; }
      if (a === "delete") {
        Modal.close();
        if (await itemAction("delete", i)) {
          list.splice(idx, 1);
          if (list.length) { idx = Math.min(idx, list.length - 1); draw(); }
        }
        return;
      }
      await itemAction(a, i);
      const upd = state.gallery.find((g) => g.id === i.id);
      if (upd) { list[idx] = upd; draw(); }
    }));
  };
  draw();
}

/* ------------------------------------------------------------------ collections */
async function loadPresets() {
  try { state.presets = await api("/api/presets"); } catch { state.presets = []; }
  $('[data-bind="presetCount"]').textContent = state.presets.length;
}
function renderCollections() {
  const grid = $("#presetGrid");
  grid.innerHTML = state.presets.length ? state.presets.map((p) => `
    <article class="preset"><h3>${esc(p.name)}<span class="tag">${esc(p.mode)}</span></h3>
      <p>${esc(p.values.prompt || "(no prompt)")}</p>
      <p>${esc([p.values.style && p.values.style !== "none" ? styleById(p.values.style).name : "", p.values.aspect, p.values.quality].filter(Boolean).join(" · "))}</p>
      <div class="btn-row"><button type="button" class="btn primary sm" data-preset="${p.id}" data-pa="apply">Use</button><button type="button" class="btn ghost sm" data-preset="${p.id}" data-pa="delete" aria-label="Delete preset ${esc(p.name)}">${icon("trash")}</button></div></article>`).join("")
    : `<p class="muted">No presets yet. In Image or Video, press <b>+</b> next to Style to save the current prompt and settings.</p>`;
  $$("[data-preset]", grid).forEach((b) => b.addEventListener("click", async () => {
    const p = state.presets.find((x) => x.id === b.dataset.preset);
    if (!p) return;
    if (b.dataset.pa === "apply") return applyPreset(p);
    if (!(await Modal.confirm(`Delete preset “${p.name}”?`, "", "Delete"))) return;
    try { await api(`/api/presets/${p.id}`, { method: "DELETE" }); await loadPresets(); renderCollections(); renderRecent(); }
    catch (e) { toast(e.message, "error"); }
  }));
  const favs = state.gallery.filter((g) => g.favorite);
  $("#favGrid").innerHTML = favs.length ? favs.map((i) => thumbHtml(i, 'role="listitem"')).join("") : `<p class="muted">Star images to collect them here.</p>`;
  $$("#favGrid .thumb").forEach((t) => t.addEventListener("click", () => openLightbox(t.dataset.id, () => state.gallery.filter((g) => g.favorite))));
}
async function savePreset() {
  const mode = state.mode === "video" ? "video" : "image";
  const values = mode === "image"
    ? { ...formValues($("form.mode-image")), style: state.style, aspect: state.aspect, quality: state.quality, count: state.count }
    : formValues($("form.mode-video"));
  const name = await Modal.prompt("Save preset", "Name", (values.prompt || "").split(/[,.]/)[0].slice(0, 40) || "My preset");
  if (name === null) return;
  try {
    await api("/api/presets", { body: { name, mode, values } });
    await loadPresets(); renderRecent();
    toast(`Preset “${name}” saved`, "ok", { action: { label: "View", run: () => setView("collections") } });
  } catch (e) { toast(e.message, "error"); }
}
function applyPreset(p) {
  const v = p.values || {};
  if (p.mode === "video") { setView("studio"); setMode("video"); applyValues($("form.mode-video"), v); }
  else {
    setView("studio"); setMode("image");
    applyValues($("form.mode-image"), v);
    if (v.style) state.style = v.style;
    if (v.aspect && state.meta.aspects[v.aspect]) state.aspect = v.aspect;
    if (v.quality) state.quality = v.quality;
    if (v.count) state.count = clamp(+v.count, 1, 4);
    renderImageRows();
  }
  persist();
  toast(`Preset “${p.name}” loaded`, "ok");
}

/* ------------------------------------------------------------------ modal */
const Modal = {
  lastFocus: null, onKey: null, resolver: null,
  open({ title, body, foot = "", cls = "", onKey = null }) {
    const m = $("#modal");
    if (m.hidden) this.lastFocus = document.activeElement;
    $(".modal", m).className = `modal ${cls}`;
    $("#modalTitle").textContent = title;
    $("#modalBody").innerHTML = body;
    $("#modalFoot").innerHTML = foot;
    hydrateIcons(m);
    this.onKey = onKey;
    m.hidden = false;
    const first = $("#modalBody [aria-checked='true']") || $("#modalBody input:not([type=hidden]), #modalBody textarea, #modalBody button") || $(".modal-head .icon-btn", m);
    first && first.focus({ preventScroll: true });
    $$("[data-goto]", m).forEach((b) => b.addEventListener("click", () => { this.close(); setView(b.dataset.goto); }));
  },
  close(result) {
    const m = $("#modal");
    if (m.hidden) return;
    m.hidden = true; $("#modalBody").innerHTML = "";
    this.onKey = null;
    if (this.resolver) { const r = this.resolver; this.resolver = null; r(result); }
    if (this.lastFocus && document.contains(this.lastFocus)) this.lastFocus.focus({ preventScroll: true });
  },
  confirm(title, text, okLabel = "OK") {
    return new Promise((resolve) => {
      this.open({ title, cls: "narrow", body: text ? `<p class="muted">${esc(text)}</p>` : "", foot: `<button type="button" class="btn ghost sm" data-r="0">Cancel</button><button type="button" class="btn ${/delete/i.test(okLabel) ? "danger" : "primary"} sm" data-r="1">${esc(okLabel)}</button>` });
      this.resolver = (v) => resolve(!!v);
      $$("#modalFoot [data-r]").forEach((b) => b.addEventListener("click", () => this.close(b.dataset.r === "1")));
      $('#modalFoot [data-r="1"]').focus();
    });
  },
  prompt(title, label, value = "") {
    return new Promise((resolve) => {
      this.open({ title, cls: "narrow", body: `<form id="mPrompt"><label class="field"><span>${esc(label)}</span><input name="v" maxlength="60" value="${esc(value)}" required></label></form>`, foot: `<button type="button" class="btn ghost sm" data-r="0">Cancel</button><button type="submit" form="mPrompt" class="btn primary sm">Save</button>` });
      this.resolver = (v) => resolve(v === undefined || v === false ? null : v);
      const input = $("#mPrompt input"); input.select();
      $("#mPrompt").addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) { input.setAttribute("aria-invalid", "true"); return; } this.close(v); });
      $('#modalFoot [data-r="0"]').addEventListener("click", () => this.close(null));
    });
  },
};

/* ------------------------------------------------------------------ mask painting */
const Mask = {
  canvas: null, ctx: null, painting: false, painted: false, last: null, item: null,
  init() {
    this.canvas = $("#maskCanvas"); this.ctx = this.canvas.getContext("2d");
    const layer = $("#maskLayer"), cursor = $("#brushCursor");
    const pos = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (this.canvas.width / r.width), y: (e.clientY - r.top) * (this.canvas.height / r.height), scale: r.width / this.canvas.width };
    };
    const brush = () => +$('form.tool-edit [name="brush"]').value * (this.canvas.width / 1024);
    layer.addEventListener("pointermove", (e) => {
      const p = pos(e);
      const d = brush() * p.scale;
      cursor.style.width = cursor.style.height = `${d}px`;
      cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`;
      if (this.painting) this.stroke(p);
    });
    layer.addEventListener("pointerdown", (e) => {
      if (!this.item || e.button !== 0) return;
      layer.setPointerCapture(e.pointerId);
      this.painting = true; this.last = null; this.stroke(pos(e));
    });
    const stop = () => { this.painting = false; this.last = null; };
    layer.addEventListener("pointerup", stop); layer.addEventListener("pointercancel", stop);
  },
  stroke(p) {
    const ctx = this.ctx;
    const erase = $('form.tool-edit [name="brushMode"]:checked').value === "erase";
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.strokeStyle = ctx.fillStyle = "rgb(245,134,42)";
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = +$('form.tool-edit [name="brush"]').value * (this.canvas.width / 1024);
    ctx.beginPath();
    if (this.last) { ctx.moveTo(this.last.x, this.last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
    else { ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); }
    this.last = p;
    if (!erase) this.painted = true;
  },
  load(item) {
    this.item = item; this.painted = false;
    if (!item) return;
    const img = new Image();
    img.onload = () => {
      this.canvas.width = img.naturalWidth; this.canvas.height = img.naturalHeight;
      this.canvas.style.backgroundImage = `url('${mediaUrl(item)}')`;
      this.canvas.style.backgroundSize = "100% 100%";
      this.canvas.style.opacity = "1";
      this.ctx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
    };
    img.src = mediaUrl(item);
  },
  clear() { this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); this.painted = false; },
  hasPaint() {
    if (!this.painted || !this.canvas.width) return false;
    const data = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
    for (let i = 3; i < data.length; i += 16) if (data[i] > 0) return true;
    return false;
  },
  dataUrl() { return this.canvas.toDataURL("image/png"); },
};

/* ------------------------------------------------------------------ editor */
const FILTERS = [
  ["none", "Original", ""], ["vivid", "Vivid", "saturate(1.45) contrast(1.08)"], ["warm", "Warm", "sepia(.25) saturate(1.2) hue-rotate(-6deg)"],
  ["cool", "Cool", "saturate(1.05) hue-rotate(14deg) brightness(1.02)"], ["fade", "Fade", "contrast(.82) brightness(1.08) saturate(.78)"],
  ["mono", "Mono", "grayscale(1)"], ["noir", "Noir", "grayscale(1) contrast(1.45) brightness(.95)"], ["sepia", "Sepia", "sepia(.85)"],
];
const ADJ0 = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, hue: 0, blur: 0, vignette: 0 };

const Editor = {
  item: null, img: null, ops: null, undo: [], redo: [], cropping: false, crop: null, view: null,
  fresh() { return { rot: 0, fh: false, fv: false, crop: null, adj: { ...ADJ0 }, filter: "none" }; },
  init() {
    $("#edFilters").innerHTML = FILTERS.map(([id, label]) => `<button type="button" class="filter" role="radio" data-filter-id="${id}" aria-checked="${id === "none"}"><canvas width="72" height="72"></canvas>${label}</button>`).join("");
    $$(".filter").forEach((b) => b.addEventListener("click", () => { if (!this.img) return; this.push(); this.ops.filter = b.dataset.filterId; this.sync(); }));
    $$(".adj").forEach((row) => {
      const input = $("input", row), out = $("output", row), key = row.dataset.adj;
      const label = $("label", row);
      label.id = `adj-${key}`; input.setAttribute("aria-labelledby", label.id);
      input.addEventListener("pointerdown", () => this.img && this.push());
      input.addEventListener("keydown", (e) => { if (this.img && /Arrow|Page|Home|End/.test(e.key) && !e.repeat) this.push(); });
      input.addEventListener("input", () => { if (!this.img) return; this.ops.adj[key] = +input.value; out.textContent = input.value; setRangeFill(input); this.render(); });
      input.addEventListener("dblclick", () => { if (!this.img) return; this.push(); this.ops.adj[key] = 0; this.sync(); });
    });
    this.initCrop();
    this.sync();
  },
  async open(item) {
    if (!item || item.kind !== "image") { toast("The editor works on still images.", "warn"); return; }
    const img = new Image();
    img.decoding = "async";
    try {
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = mediaUrl(item); });
    } catch { toast("Could not open that image.", "error"); return; }
    this.item = item; this.img = img; this.ops = this.fresh(); this.undo = []; this.redo = []; this.cropping = false;
    $("#edEmpty").hidden = true; $("#edStage").hidden = false;
    this.thumbs(); this.sync();
  },
  push() { this.undo.push(JSON.stringify(this.ops)); if (this.undo.length > 60) this.undo.shift(); this.redo = []; this.buttons(); },
  doUndo() { if (!this.undo.length) return; this.redo.push(JSON.stringify(this.ops)); this.ops = JSON.parse(this.undo.pop()); this.sync(); },
  doRedo() { if (!this.redo.length) return; this.undo.push(JSON.stringify(this.ops)); this.ops = JSON.parse(this.redo.pop()); this.sync(); },
  buttons() {
    const none = !this.img;
    $$(".ed-group input, .ed-group button, .ed-actions button").forEach((el) => { el.disabled = none; });
    $('[data-action="ed-undo"]').disabled = none || !this.undo.length;
    $('[data-action="ed-redo"]').disabled = none || !this.redo.length;
  },
  sync() {
    const ops = this.ops || this.fresh();
    $$(".adj").forEach((row) => { const i = $("input", row); i.value = ops.adj[row.dataset.adj]; $("output", row).textContent = i.value; setRangeFill(i); });
    $$(".filter").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.filterId === ops.filter)));
    this.buttons();
    if (this.img) this.render();
  },
  cssFilter(ops, scale = 1) {
    const a = ops.adj, parts = [];
    if (a.brightness) parts.push(`brightness(${1 + a.brightness / 100})`);
    if (a.contrast) parts.push(`contrast(${1 + a.contrast / 100})`);
    if (a.saturation) parts.push(`saturate(${1 + a.saturation / 100})`);
    if (a.hue) parts.push(`hue-rotate(${a.hue}deg)`);
    if (a.blur) parts.push(`blur(${(a.blur * scale).toFixed(2)}px)`);
    const f = FILTERS.find((x) => x[0] === ops.filter);
    if (f && f[2]) parts.push(f[2]);
    return parts.join(" ") || "none";
  },
  /* Draw the edited image. scale<1 for the on-screen preview. skipCrop shows the full frame (while cropping). */
  draw(target, ops, scale, skipCrop = false) {
    const img = this.img, iw = img.naturalWidth, ih = img.naturalHeight;
    const swap = ops.rot % 2 !== 0;
    const tw = Math.round((swap ? ih : iw) * scale), th = Math.round((swap ? iw : ih) * scale);
    const full = document.createElement("canvas");
    full.width = tw; full.height = th;
    const fx = full.getContext("2d");
    fx.filter = this.cssFilter(ops, scale);
    fx.translate(tw / 2, th / 2);
    fx.rotate((ops.rot * Math.PI) / 2);
    fx.scale(ops.fh ? -1 : 1, ops.fv ? -1 : 1);
    fx.drawImage(img, (-iw * scale) / 2, (-ih * scale) / 2, iw * scale, ih * scale);
    fx.setTransform(1, 0, 0, 1, 0, 0); fx.filter = "none";
    const c = !skipCrop && ops.crop ? ops.crop : { x: 0, y: 0, w: 1, h: 1 };
    const ow = Math.max(1, Math.round(c.w * tw)), oh = Math.max(1, Math.round(c.h * th));
    target.width = ow; target.height = oh;
    const ctx = target.getContext("2d");
    ctx.drawImage(full, c.x * tw, c.y * th, c.w * tw, c.h * th, 0, 0, ow, oh);
    const a = ops.adj;
    if (a.warmth) {
      ctx.globalCompositeOperation = "soft-light";
      ctx.fillStyle = a.warmth > 0 ? `rgba(255,140,40,${a.warmth / 140})` : `rgba(40,130,255,${-a.warmth / 140})`;
      ctx.fillRect(0, 0, ow, oh);
      ctx.globalCompositeOperation = "source-over";
    }
    if (a.vignette) {
      const g = ctx.createRadialGradient(ow / 2, oh / 2, Math.min(ow, oh) * 0.3, ow / 2, oh / 2, Math.hypot(ow, oh) / 2);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, `rgba(0,0,0,${a.vignette / 100 * 0.85})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, ow, oh);
    }
  },
  previewScale() { const m = Math.max(this.img.naturalWidth, this.img.naturalHeight); return Math.min(1, 1600 / m); },
  render() {
    if (!this.img) return;
    this.draw($("#edCanvas"), this.ops, this.previewScale(), this.cropping);
    if (this.cropping) this.placeCrop();
  },
  thumbs() {
    const small = { ...this.fresh() };
    const scale = 72 / Math.min(this.img.naturalWidth, this.img.naturalHeight);
    $$(".filter").forEach((b) => {
      const c = $("canvas", b), tmp = document.createElement("canvas");
      this.draw(tmp, { ...small, filter: b.dataset.filterId }, scale);
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, 72, 72);
      ctx.drawImage(tmp, (tmp.width - 72) / 2, (tmp.height - 72) / 2, 72, 72, 0, 0, 72, 72);
    });
  },
  rotate(dir) {
    if (!this.img) return;
    this.push();
    const o = this.ops;
    o.rot = (o.rot + dir + 4) % 4;
    if (o.crop) {
      const c = o.crop;
      o.crop = dir > 0 ? { x: 1 - (c.y + c.h), y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - (c.x + c.w), w: c.h, h: c.w };
    }
    this.sync();
  },
  flip(axis) {
    if (!this.img) return;
    this.push();
    const o = this.ops;
    const visualH = axis === "h";
    // flips are applied before rotation, so swap axes when the image is sideways
    if ((o.rot % 2 === 0) === visualH) o.fh = !o.fh; else o.fv = !o.fv;
    if (o.crop) { const c = o.crop; o.crop = visualH ? { ...c, x: 1 - (c.x + c.w) } : { ...c, y: 1 - (c.y + c.h) }; }
    this.sync();
  },
  reset() { if (!this.img) return; this.push(); this.ops = this.fresh(); this.cropping = false; this.toggleCropUi(); this.sync(); },
  /* crop UI */
  initCrop() {
    const box = $("#cropBox");
    let drag = null;
    box.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      box.setPointerCapture(e.pointerId);
      drag = { mode: e.target.dataset.h || "move", sx: e.clientX, sy: e.clientY, start: { ...this.crop } };
    });
    box.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const r = $("#edCanvas").getBoundingClientRect();
      const dx = (e.clientX - drag.sx) / r.width, dy = (e.clientY - drag.sy) / r.height;
      const s = drag.start, min = 0.04;
      let { x, y, w, h } = s;
      if (drag.mode === "move") { x = clamp(s.x + dx, 0, 1 - s.w); y = clamp(s.y + dy, 0, 1 - s.h); }
      else {
        if (drag.mode.includes("w")) { x = clamp(s.x + dx, 0, s.x + s.w - min); w = s.x + s.w - x; }
        if (drag.mode.includes("e")) { w = clamp(s.w + dx, min, 1 - s.x); }
        if (drag.mode.includes("n")) { y = clamp(s.y + dy, 0, s.y + s.h - min); h = s.y + s.h - y; }
        if (drag.mode.includes("s")) { h = clamp(s.h + dy, min, 1 - s.y); }
        const ratio = this.cropRatio();
        if (ratio) {
          const aspect = r.width / r.height; // normalized units -> pixels
          h = (w * aspect) / ratio;
          if (y + h > 1) { h = 1 - y; w = (h * ratio) / aspect; }
          if (drag.mode.includes("n")) y = s.y + s.h - h;
          if (drag.mode.includes("w")) x = s.x + s.w - w;
          if (y < 0) { y = 0; h = s.y + s.h; w = (h * ratio) / aspect; if (drag.mode.includes("w")) x = s.x + s.w - w; }
          if (x < 0) { x = 0; }
        }
      }
      this.crop = { x, y, w, h };
      this.placeCrop();
    });
    const end = () => { drag = null; };
    box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
    $$('input[name="cropRatio"]').forEach((r) => r.addEventListener("change", () => this.applyRatio()));
  },
  cropRatio() { const v = $('input[name="cropRatio"]:checked').value; return v === "free" ? 0 : +v; },
  applyRatio() {
    const ratio = this.cropRatio();
    if (!ratio || !this.crop) return;
    const r = $("#edCanvas").getBoundingClientRect(), aspect = r.width / r.height;
    let w = 0.9, h = (w * aspect) / ratio;
    if (h > 0.9) { h = 0.9; w = (h * ratio) / aspect; }
    this.crop = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    this.placeCrop();
  },
  placeCrop() {
    const canvas = $("#edCanvas"), stage = $("#edStage"), box = $("#cropBox");
    const r = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect();
    const c = this.crop;
    Object.assign(box.style, { left: `${r.left - s.left + c.x * r.width}px`, top: `${r.top - s.top + c.y * r.height}px`, width: `${c.w * r.width}px`, height: `${c.h * r.height}px` });
  },
  toggleCropUi() {
    $("#cropBox").hidden = !this.cropping;
    $(".crop-opts").hidden = !this.cropping;
    $('[data-action="ed-crop"]').setAttribute("aria-pressed", String(this.cropping));
  },
  startCrop() {
    if (!this.img) return;
    if (this.cropping) return this.cancelCrop();
    this.cropping = true;
    this.crop = this.ops.crop ? { ...this.ops.crop } : { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
    this.toggleCropUi(); this.render();
    requestAnimationFrame(() => { this.applyRatio(); this.placeCrop(); });
  },
  applyCrop() {
    this.push();
    const c = this.crop;
    this.ops.crop = c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.999 && c.h >= 0.999 ? null : { ...c };
    this.cropping = false; this.toggleCropUi(); this.sync();
  },
  cancelCrop() { this.cropping = false; this.toggleCropUi(); this.render(); },
  fit() { if (this.img && this.cropping) requestAnimationFrame(() => this.placeCrop()); },
  exportUrl() { const c = document.createElement("canvas"); this.draw(c, this.ops, 1); return c.toDataURL("image/png"); },
  async save() {
    if (!this.img) return;
    if (this.cropping) this.applyCrop();
    const btn = $('[data-action="ed-save"]');
    btn.disabled = true;
    try {
      const item = await api("/api/upload/dataurl", { body: { data: this.exportUrl(), parent: this.item.id } });
      state.gallery.unshift(item); state.current = item;
      renderRecent(); renderStage();
      this.item = item; this.undo = []; this.redo = []; this.buttons();
      toast("Saved as a new image in your library", "ok", { action: { label: "Show", run: () => { setView("studio"); setMode("image"); } } });
    } catch (e) { toast(e.message, "error"); }
    finally { btn.disabled = false; }
  },
  download() {
    if (!this.img) return;
    const a = document.createElement("a");
    a.href = this.exportUrl(); a.download = `ember-edit-${Date.now()}.png`;
    document.body.append(a); a.click(); a.remove();
  },
};

/* ------------------------------------------------------------------ settings */
const MODEL_LABELS = {
  image_model: "Qwen-Image model", text_encoder: "Text encoder", vae: "VAE", turbo_lora: "Turbo LoRA",
  video_model: "Video model (Wan 2.2)", video_text_encoder: "Video text encoder", video_vae: "Video VAE", upscale_model: "Upscale model",
};
async function loadSettings() {
  try {
    state.settings = await api("/api/settings");
    const f = $("#settingsForm");
    renderModelFields();
    applyValues(f, state.settings);
    $("#saveState").textContent = "";
  } catch (e) { toast(e.message, "error"); }
}
function renderModelFields() {
  const box = $("#modelFields");
  const report = state.setup && state.setup.models ? Object.fromEntries(state.setup.models.map((m) => [m.key, m])) : {};
  box.innerHTML = Object.entries(MODEL_LABELS).map(([key, label]) => {
    const opts = new Set(report[key]?.options || []);
    const cur = state.settings[key] || "";
    if (cur) opts.add(cur);
    const auto = report[key]?.picked && !cur ? ` (${report[key].picked})` : "";
    return `<label class="field"><span>${label}</span><select name="${key}"><option value="">Auto${esc(auto)}</option>${[...opts].sort().map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join("")}</select></label>`;
  }).join("");
}
async function saveSettings(silent = false) {
  const f = $("#settingsForm");
  const v = formValues(f);
  v.llm_temperature = Number.parseFloat(v.llm_temperature);
  if (!Number.isFinite(v.llm_temperature)) delete v.llm_temperature;
  for (const k of ["comfy_url", "llm_url"]) {
    const input = f.elements[k];
    const ok = /^https?:\/\/[^\s/]+(\/.*)?$/i.test(v[k].trim());
    input.setAttribute("aria-invalid", String(!ok));
    if (!ok) { toast(`${k === "comfy_url" ? "ComfyUI" : "LLM server"} address must start with http:// or https://`, "error"); input.focus(); throw new Error("invalid"); }
  }
  state.settings = await api("/api/settings", { body: v });
  $$("#toasts .toast.error").forEach((t) => t.remove());
  $("#saveState").textContent = "Saved";
  if (!silent) toast("Settings saved", "ok");
  refreshStatus();
}
async function checkSetup(btn) {
  btn && (btn.disabled = true);
  const rep = $("#setupReport");
  rep.innerHTML = `<p class="muted small">Checking ComfyUI...</p>`;
  try {
    try { await saveSettings(true); } catch { return; }
    const r = await api("/api/setup");
    state.setup = r;
    if (!r.comfy.ok) {
      rep.innerHTML = `<div class="rep-group"><div class="rep-item bad">${icon("x")}<span>${esc(r.comfy.error)}<small>Start ComfyUI (run_nvidia_gpu.bat in the portable build) and check the address. Or switch the engine to Demo to try the app.</small></span></div></div>`;
      return;
    }
    const nodeGroups = {};
    for (const n of r.nodes) (nodeGroups[n.group] = nodeGroups[n.group] || []).push(n);
    const groupName = { image: "Image + edit nodes", video: "Video nodes", upscale: "Upscale nodes", optional: "Optional nodes" };
    let html = `<div class="rep-group"><div class="rep-item ok">${icon("check")}<span>ComfyUI ${esc(r.comfy.version || "")} connected${r.comfy.device ? ` · ${esc(r.comfy.device)}` : ""}${r.comfy.vram_total ? `<small>${(r.comfy.vram_total / 2 ** 30).toFixed(1)} GB VRAM</small>` : ""}</span></div></div>`;
    for (const [g, list] of Object.entries(nodeGroups)) {
      const missing = list.filter((n) => !n.ok);
      html += `<div class="rep-group"><h3>${groupName[g] || g}</h3>${missing.length ? missing.map((n) => `<div class="rep-item ${g === "optional" ? "opt" : "bad"}">${icon(g === "optional" ? "alert" : "x")}<span>${esc(n.name)} missing${n.hint ? `<small>${esc(n.hint)}</small>` : g === "image" ? "<small>Update ComfyUI to 0.39 or newer.</small>" : ""}</span></div>`).join("") : `<div class="rep-item ok">${icon("check")}<span>All ${list.length} present</span></div>`}</div>`;
    }
    html += `<div class="rep-group"><h3>Model files</h3>${r.models.map((m) => `<div class="rep-item ${m.ok ? "ok" : ["turbo_lora", "upscale_model", "video_model", "video_text_encoder", "video_vae"].includes(m.key) ? "opt" : "bad"}">${icon(m.ok ? "check" : "alert")}<span>${MODEL_LABELS[m.key]}: ${m.ok ? esc(m.picked) : "not found"}${m.ok ? "" : `<small>${esc(m.error || m.help)}</small>`}</span></div>`).join("")}</div>`;
    rep.innerHTML = html;
    renderModelFields(); applyValues($("#settingsForm"), state.settings);
  } catch (e) { rep.innerHTML = `<p class="small" style="color:var(--danger)">${esc(e.message)}</p>`; }
  finally { btn && (btn.disabled = false); }
}
async function testLlm(btn) {
  btn.disabled = true;
  const out = $("#llmResult");
  out.textContent = "Testing...";
  try {
    try { await saveSettings(true); } catch { out.textContent = ""; return; }
    const r = await api("/api/llm/models");
    if (r.ok) {
      out.textContent = r.models.length ? `Connected: ${r.models.length} model${r.models.length > 1 ? "s" : ""}` : "Connected, but no models are loaded.";
      $("#llmModels").innerHTML = r.models.map((m) => `<option value="${esc(m)}">`).join("");
    } else out.textContent = r.error;
  } catch (e) { out.textContent = e.message; }
  finally { btn.disabled = false; }
}

/* ------------------------------------------------------------------ drag & drop / paste */
async function importFiles(files, { target } = {}) {
  const imgs = [...files].filter((f) => f.type.startsWith("image/"));
  if (!imgs.length) { toast("Drop image files (PNG, JPG, WebP).", "warn"); return; }
  let last = null;
  for (const f of imgs) last = (await uploadFile(f)) || last;
  if (!last) return;
  if (target) return setSlot(target, last);
  if (state.view === "editor") return Editor.open(last);
  if (state.view === "studio" && state.mode === "tools" && state.tool === "edit") return setSlot("editSource", last);
  if (state.view === "studio" && state.mode === "tools" && state.tool === "upscale") return setSlot("upSource", last);
  state.current = last; state.compare = null; renderStage();
  toast(imgs.length > 1 ? `${imgs.length} images imported` : "Image imported", "ok");
}

function initDnD() {
  let depth = 0;
  const overlay = $("#dropOverlay");
  window.addEventListener("dragenter", (e) => { if (![...e.dataTransfer.types].includes("Files")) return; depth++; overlay.hidden = false; });
  window.addEventListener("dragleave", () => { depth = Math.max(0, depth - 1); if (!depth) overlay.hidden = true; });
  window.addEventListener("dragover", (e) => { if ([...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault(); depth = 0; overlay.hidden = true;
    const slot = e.target.closest && e.target.closest(".source-slot");
    importFiles(e.dataTransfer.files, { target: slot ? slot.dataset.slot : null });
  });
  window.addEventListener("paste", (e) => {
    if (e.target.closest && e.target.closest("input, textarea")) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) { e.preventDefault(); importFiles(files); }
  });
}

/* ------------------------------------------------------------------ wiring */
function bind() {
  hydrateIcons();
  $$(".tab").forEach((t) => t.addEventListener("click", () => setMode(t.dataset.mode)));
  $(".tabs").addEventListener("keydown", (e) => {
    const tabs = $$(".tab"), i = tabs.indexOf(document.activeElement);
    if (i < 0 || !["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const n = tabs[(i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length];
    n.focus(); setMode(n.dataset.mode);
  });
  $$(".rail-btn").forEach((b) => b.addEventListener("click", () => setView(b.dataset.view)));
  $$("[data-view-link]").forEach((b) => b.addEventListener("click", () => setView(b.dataset.viewLink)));
  $("#enginePill").addEventListener("click", () => {
    const st = state.status;
    if (st && st.phone) return;
    setView(st && st.engine === "comfyui" && !st.comfy.ok && st.setup && !st.setup.configured ? "setup" : "settings");
  });
  Setup.bind();
  Remote.bind();
  $$(".tool-seg > button").forEach((b) => b.addEventListener("click", () => setTool(b.dataset.tool)));

  // forms
  $$("form.mode, form.tool").forEach((form) => {
    form.addEventListener("input", (e) => {
      if (e.target.tagName === "TEXTAREA") {
        updateCounter(e.target);
        const rev = e.target.closest(".prompt-card")?.querySelector(".revert-row");
        if (rev && !rev.hidden && state.lastPrompt[e.target.id] === undefined) rev.hidden = true;
      }
      if (e.target.type === "range") setRangeFill(e.target);
      if (e.target.name === "detail") renderImageRows();
      persist();
    });
    form.addEventListener("change", persist);
  });
  $("form.mode-image").addEventListener("submit", (e) => { e.preventDefault(); submitJob("image", e.submitter); });
  $("form.mode-video").addEventListener("submit", (e) => { e.preventDefault(); submitJob("video", e.submitter); });
  $("form.tool-edit").addEventListener("submit", (e) => { e.preventDefault(); submitJob("edit", e.submitter); });
  $("form.tool-upscale").addEventListener("submit", (e) => { e.preventDefault(); submitJob("upscale", e.submitter); });
  $("form.tool-enhance").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = $('button[type="submit"]', f), v = formValues(f);
    if (!v.prompt.trim()) { toast("Write a rough idea first.", "warn"); $("#enhIn").focus(); return; }
    btn.disabled = true; btn.classList.add("busy");
    try {
      const r = await api("/api/enhance", { body: { prompt: v.prompt, mode: v.mode } });
      $(".enh-out", f).hidden = false; $("#enhOut").value = r.prompt;
      $('[data-bind="enhSource"]').textContent = r.source === "llm" ? "Written by your local LLM." : (r.note || "Written by the offline enhancer (no LLM configured).");
    } catch (err) { toast(err.message, "error"); }
    finally { btn.disabled = false; btn.classList.remove("busy"); }
  });
  $("#useMask").addEventListener("change", () => {
    $(".mask-tools").hidden = !$("#useMask").checked;
    if ($("#useMask").checked && !state.slots.editSource) toast("Choose the image to edit first, then paint on the preview.", "warn");
    if ($("#useMask").checked) state.compare = null; // back to painting
    renderStage();
  });
  $(".mask-tools").addEventListener("pointerdown", () => { if (state.compare) { state.compare = null; renderStage(); } });
  $('form.tool-edit [name="brush"]').addEventListener("input", (e) => setRangeFill(e.target));

  // global click delegation
  document.addEventListener("click", async (e) => {
    const t = e.target.closest("[data-action], [data-act], [data-slot-act]");
    if (!t) {
      if (e.target.closest("#previewCaption")) $("#previewCaption").classList.toggle("open");
      return;
    }
    if (t.dataset.act) return itemAction(t.dataset.act, shownItem());
    if (t.dataset.slotAct) {
      const slot = t.closest(".source-slot").dataset.slot;
      if (t.dataset.slotAct === "pick") pickFromLibrary(SLOT_TITLES[slot], (item) => setSlot(slot, item));
      else if (t.dataset.slotAct === "clear") setSlot(slot, null);
      else if (t.dataset.slotAct === "current") setSlot(slot, state.current);
      return;
    }
    const a = t.dataset.action;
    switch (a) {
      case "pick-style": return pickStyle();
      case "pick-model": return pickModel();
      case "pick-format": return pickFormat();
      case "save-preset": return savePreset();
      case "enhance-now": return enhanceNow(t);
      case "revert-prompt": {
        const ta = document.getElementById(t.dataset.target);
        if (state.lastPrompt[ta.id] !== undefined) { ta.value = state.lastPrompt[ta.id]; delete state.lastPrompt[ta.id]; updateCounter(ta); persist(); }
        t.closest(".revert-row").hidden = true; ta.focus(); return;
      }
      case "cancel-job": {
        const id = state.focusJob;
        if (!id) return;
        try { await api(`/api/jobs/${id}/cancel`, { body: {} }); } catch (err) { toast(err.message, "warn"); }
        return;
      }
      case "modal-close": return Modal.close();
      case "mask-clear": state.compare = null; renderStage(); return Mask.clear();
      case "cmp-continue": {
        const after = state.compare && state.compare.after;
        if (!after) return;
        state.compare = null;
        const slot = state.tool === "upscale" ? "upSource" : "editSource";
        setSlot(slot, after);
        if (slot === "editSource") $("#editPrompt").select();
        return;
      }
      case "cmp-close": state.compare = null; return renderStage();
      case "enh-copy": await copyText($("#enhOut").value); return toast("Copied", "ok");
      case "enh-use": {
        const to = t.dataset.to, ta = to === "video" ? $("#vidPrompt") : $("#imgPrompt");
        ta.value = $("#enhOut").value; updateCounter(ta); setMode(to); ta.focus(); persist(); return;
      }
      case "open-folder": try { await api("/api/open-folder", { body: {} }); } catch (err) { toast(err.message, "error"); } return;
      case "check-setup": return checkSetup(t);
      case "test-llm": return testLlm(t);
      case "ed-pick": return pickFromLibrary("Open in editor", (item) => Editor.open(item));
      case "ed-undo": return Editor.doUndo();
      case "ed-redo": return Editor.doRedo();
      case "ed-rotate": return Editor.rotate(+t.dataset.dir);
      case "ed-flip": return Editor.flip(t.dataset.axis);
      case "ed-crop": return Editor.startCrop();
      case "ed-crop-apply": return Editor.applyCrop();
      case "ed-crop-cancel": return Editor.cancelCrop();
      case "ed-reset": return Editor.reset();
      case "ed-save": return Editor.save();
      case "ed-download": return Editor.download();
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.matches("[data-slot-file]")) {
      const slot = e.target.closest(".source-slot").dataset.slot;
      const f = e.target.files[0];
      if (f) uploadFile(f).then((item) => item && setSlot(slot, item));
    }
  });
  $("#libUpload").addEventListener("change", (e) => { importFiles(e.target.files); e.target.value = ""; });
  $("#edUpload").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) { const item = await uploadFile(f); if (item) Editor.open(item); } });
  $("#libSearch").addEventListener("input", (e) => { state.libQuery = e.target.value; renderLibrary(); });
  $$(".filter-chips .chip").forEach((c) => c.addEventListener("click", () => {
    state.libFilter = c.dataset.filter;
    $$(".filter-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    renderLibrary();
  }));
  $(".cmp-range").addEventListener("input", (e) => $("#compare").style.setProperty("--pos", `${e.target.value}%`));
  $("#settingsForm").addEventListener("submit", async (e) => { e.preventDefault(); try { await saveSettings(); } catch (err) { if (err.message !== "invalid") toast(err.message, "error"); } });
  $("#settingsForm").addEventListener("input", () => { $("#saveState").textContent = "Unsaved changes"; });
  $("#modal").addEventListener("mousedown", (e) => { if (e.target.id === "modal") Modal.close(); });

  // keyboard
  document.addEventListener("keydown", (e) => {
    const modalOpen = !$("#modal").hidden;
    if (modalOpen) {
      if (e.key === "Escape") { e.preventDefault(); Modal.close(); return; }
      if (e.key === "Tab") { // focus trap
        const f = $$('#modal button:not([disabled]), #modal input, #modal select, #modal textarea, #modal [tabindex]:not([tabindex="-1"])').filter((x) => x.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (Modal.onKey && !e.target.closest("input, textarea")) Modal.onKey(e);
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && state.view === "studio") {
      e.preventDefault();
      const form = state.mode === "tools" ? $(`form.tool[data-tool="${state.tool}"]`) : $(`form.mode-${state.mode}`);
      form && form.requestSubmit();
      return;
    }
    if (state.view === "editor" && (e.ctrlKey || e.metaKey) && !e.target.closest("input, textarea")) {
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); Editor.doUndo(); }
      else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); Editor.doRedo(); }
    }
    if (state.view === "editor" && e.key === "Enter" && Editor.cropping && !e.target.closest("input, textarea, button")) { e.preventDefault(); Editor.applyCrop(); }
    if (state.view === "editor" && e.key === "Escape" && Editor.cropping) Editor.cancelCrop();
  });
  window.addEventListener("resize", () => Editor.fit());
  $$('input[type="range"]').forEach(setRangeFill);
}

/* ------------------------------------------------------------------ setup (auto download + install) */
function fmtBytes(n) {
  n = Number(n) || 0;
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (n >= 1000 && i < u.length - 1) { n /= 1000; i++; }
  return `${i < 2 ? Math.round(n) : n.toFixed(n >= 100 ? 0 : 1)} ${u[i]}`;
}
function fmtEta(s) {
  s = Math.round(s || 0);
  if (s <= 0) return "";
  if (s < 60) return `${s} s left`;
  if (s < 3600) return `${Math.round(s / 60)} min left`;
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min left`;
}
const SVC_LABEL = { running: "Running", starting: "Starting...", stopped: "Stopped", missing: "Not installed", exited: "Stopped unexpectedly", error: "Not answering" };
const Setup = {
  plan: null, picked: null, quant: "", enh: "", timer: null, locInit: false, lastStatus: "",
  bind() {
    $$('input[name="loc"]').forEach((r) => r.addEventListener("change", () => { this.syncLoc(); this.render(); }));
    $("#ownDir").addEventListener("input", () => this.renderTotal());
    $("#quantSel").addEventListener("change", (e) => { this.quant = e.target.value; this.load(); });
    $("#compList").addEventListener("change", (e) => {
      const t = e.target;
      if (t.matches('input[type="checkbox"]')) { t.checked ? this.picked.add(t.value) : this.picked.delete(t.value); this.renderTotal(); }
      if (t.matches("select[data-enh]")) { this.enh = t.value; this.load(); }
    });
    $("#instGo").addEventListener("click", () => this.install());
    $("#instCancel").addEventListener("click", async () => { try { await api("/api/install/cancel", { body: {} }); } catch (e) { toast(e.message, "error"); } });
    $("#svcRows").addEventListener("click", async (e) => {
      const b = e.target.closest("button[data-svc]");
      if (!b) return;
      b.disabled = true;
      try { const r = await api(`/api/services/${b.dataset.svc}/${b.dataset.act}`, { body: {} }); this.renderServices(r.services); this.poll(); }
      catch (err) { toast(err.message, "error"); }
      finally { b.disabled = false; }
    });
    $("#autoStart").addEventListener("change", async (e) => {
      try { await api("/api/settings", { body: { comfy_autostart: e.target.checked, ollama_autostart: e.target.checked } }); toast(e.target.checked ? "ComfyUI will start with Ember Studio" : "Auto-start off", "ok"); }
      catch (err) { toast(err.message, "error"); }
    });
  },
  async load() {
    const q = new URLSearchParams();
    if (this.quant) q.set("quant", this.quant);
    if (this.enh) q.set("enhancer_model", this.enh);
    try { this.plan = await api(`/api/install?${q}`); }
    catch (e) { toast(e.message, "error"); return; }
    const p = this.plan;
    this.quant = p.quant; this.enh = p.enhancer_model;
    if (!this.picked) this.picked = new Set(p.components.filter((c) => !c.installed && (c.required || c.default)).map((c) => c.id));
    if (!this.locInit) {
      this.locInit = true;
      const own = p.root !== p.default_root || (!p.windows && !p.comfy_found);
      $(`input[name="loc"][value="${own ? "own" : "new"}"]`).checked = true;
      if (p.root !== p.default_root) $("#ownDir").value = p.root;
      try { const st = await api("/api/settings"); $("#autoStart").checked = !!st.comfy_autostart; } catch { /* ignore */ }
    }
    this.syncLoc();
    this.render();
    this.renderState(p.state);
    this.renderServices(p.services);
    if (p.state.status === "running") this.poll();
  },
  own() { return $('input[name="loc"]:checked').value === "own"; },
  syncLoc() {
    const own = this.own(), p = this.plan;
    $("#ownDirField").hidden = !own;
    let hint = "";
    if (!p) return;
    if (own) hint = "Pick the folder that holds ComfyUI (or run_nvidia_gpu.bat). Models go into its models folder.";
    else if (!p.windows) hint = "The portable ComfyUI download is for Windows. On this system, install ComfyUI yourself and choose “My ComfyUI folder”.";
    else hint = `Installs to ${p.default_root}`;
    $("#locHint").textContent = hint;
  },
  visible() {
    const own = this.own();
    return this.plan.components.filter((c) => !(own && c.id === "comfyui" && !c.installed));
  },
  render() {
    const p = this.plan;
    if (!p) return;
    const g = p.gpu;
    const vram = g.vram_gb ? `${g.vram_gb} GB VRAM` : g.vendor === "none" ? "No supported GPU found: generation will run on the CPU (very slow)" : "VRAM unknown";
    $("#hwRows").innerHTML = `
      <div class="hw-row">${icon("chip")}<div><b>${esc(g.name || "No GPU detected")}</b><small>${esc(vram)}</small></div></div>
      <div class="hw-row">${icon("disk")}<div><b>${esc(p.free_h)} free</b><small>${esc(p.root)}</small></div></div>
      <div class="hw-row">${icon("sparkles")}<div><b>Recommended: ${esc(p.recommended_quant)}</b><small>${esc((p.quants.find((q) => q.id === p.recommended_quant) || {}).note || "")}</small></div></div>`;
    $("#quantSel").innerHTML = p.quants.map((q) => `<option value="${q.id}" ${q.id === p.quant ? "selected" : ""}>${q.id} - ${q.size_h} - ${esc(q.note)}${q.id === p.recommended_quant ? " (recommended)" : ""}</option>`).join("");
    const groups = {};
    for (const c of this.visible()) (groups[c.group] = groups[c.group] || []).push(c);
    let html = "";
    for (const [name, list] of Object.entries(groups)) {
      html += `<h3 class="comp-group">${esc(name)}</h3>`;
      for (const c of list) {
        const id = `comp-${c.id}`;
        const extra = c.id === "enhancer" ? `<select data-enh aria-label="Enhancer model">${p.enhancers.map((e) => `<option value="${esc(e.id)}" ${e.id === p.enhancer_model ? "selected" : ""}>${esc(e.id.split("/").pop())} - ${esc(e.note)}</option>`).join("")}</select>` : "";
        html += `<label class="comp ${c.installed ? "is-installed" : ""}" for="${id}" data-comp="${c.id}">
          <input type="checkbox" id="${id}" value="${c.id}" ${c.installed ? "disabled checked" : this.picked.has(c.id) ? "checked" : ""}>
          <span class="c-name">${esc(c.name)} <span class="c-badge">${this.badge(c)}</span></span>
          <span class="c-size">${c.installed || !c.size ? "" : esc(c.size_h)}</span>
          <span class="c-desc">${esc(c.desc)}</span>${extra}</label>`;
      }
    }
    $("#compList").innerHTML = html;
    this.renderTotal();
    this.lock(p.state.status === "running");
  },
  badge(c, live) {
    if (live === "running") return `<span class="badge run">Installing</span>`;
    if (live === "waiting") return `<span class="badge">Waiting</span>`;
    if (live === "paused") return `<span class="badge">Paused</span>`;
    if (live === "error") return `<span class="badge err">Failed</span>`;
    if (c.installed || live === "installed") return `<span class="badge ok">Installed</span>`;
    if (c.partial) return `<span class="badge">${Math.floor((100 * c.partial) / c.size)}% downloaded</span>`;
    return c.required ? `<span class="badge req">Required</span>` : "";
  },
  todo() {
    const vis = new Set(this.visible().map((c) => c.id));
    return this.plan.components.filter((c) => vis.has(c.id) && this.picked.has(c.id) && !c.installed);
  },
  renderTotal() {
    if (!this.plan) return;
    const todo = this.todo();
    const bytes = todo.reduce((a, c) => a + Math.max(0, c.size - c.partial), 0);
    const resume = todo.some((c) => c.partial) || ["cancelled", "error"].includes(this.plan.state.status);
    $("#instTotal").textContent = todo.length ? `Download ${fmtBytes(bytes)} · ${this.plan.free_h} free` : "Everything selected is installed.";
    $("#instGo .lbl").textContent = resume ? "Resume" : "Install";
    if (this.plan.state.status !== "running") $("#instGo").disabled = !todo.length;
  },
  lock(on) {
    $$("#compList input, #compList select, #quantSel, input[name='loc'], #ownDir").forEach((el) => {
      if (el.type === "checkbox" && el.closest(".comp.is-installed")) return;
      el.disabled = on;
    });
    $("#instGo").disabled = on || !this.todo().length;
    $("#instGo .lbl").textContent = on ? "Installing..." : $("#instGo .lbl").textContent === "Installing..." ? "Install" : $("#instGo .lbl").textContent;
    $("#instGo").classList.toggle("busy", on);
    $("#instCancel").hidden = !on;
  },
  async install() {
    const p = this.plan;
    const own = this.own();
    const dir = $("#ownDir").value.trim();
    if (own && !dir) { toast("Enter the folder of your ComfyUI.", "warn"); $("#ownDir").focus(); return; }
    const comps = this.todo().map((c) => c.id);
    if (!comps.length) return;
    if (!own && !p.windows && comps.includes("comfyui")) { toast("The portable ComfyUI is for Windows. Choose “My ComfyUI folder”.", "warn"); return; }
    $("#instGo").disabled = true;
    try {
      const st = await api("/api/install", { body: { components: comps, quant: this.quant, enhancer_model: this.enh, comfy_dir: own ? dir : p.default_root } });
      $$("#toasts .toast.warn, #toasts .toast.error").forEach((t) => t.remove());
      this.renderState(st);
      this.lock(true);
      this.poll();
    } catch (e) { toast(e.message, "error", { timeout: 12000 }); $("#instGo").disabled = false; }
  },
  poll() {
    clearTimeout(this.timer);
    const tick = async () => {
      let st;
      try { st = await api("/api/install/state"); } catch { this.timer = setTimeout(tick, 3000); return; }
      this.renderState(st);
      this.renderServices(st.services);
      const busySvc = st.services && (st.services.comfy === "starting" || st.services.ollama === "starting");
      if (st.status === "running" || busySvc) { this.timer = setTimeout(tick, 1000); return; }
      if (this.lastStatus === "running") {
        if (st.status === "done") toast("Setup complete. ComfyUI is starting with your models.", "ok", { timeout: 7000 });
        await this.load();
      }
      this.lastStatus = st.status;
      refreshStatus();
    };
    this.timer = setTimeout(tick, 500);
  },
  renderState(st) {
    const box = $("#instProg");
    const prev = this.lastStatus;
    if (st.status === "running") this.lastStatus = "running";
    box.hidden = st.status === "idle";
    box.classList.toggle("done", st.status === "done");
    $("#ipStep").textContent = st.step || (st.status === "done" ? "Setup complete" : "");
    const pct = st.total_bytes ? Math.min(100, (100 * st.done_bytes) / st.total_bytes) : st.status === "done" ? 100 : 0;
    $("#ipBar i").style.width = `${pct}%`;
    $("#ipBar").setAttribute("aria-valuenow", String(Math.round(pct)));
    $("#ipNums").textContent = st.status === "running" && st.total_bytes
      ? [`${fmtBytes(st.done_bytes)} of ${fmtBytes(st.total_bytes)}`, st.speed ? `${fmtBytes(st.speed)}/s` : "", fmtEta(st.eta)].filter(Boolean).join(" · ")
      : "";
    $("#ipError").hidden = !st.error;
    $("#ipError").textContent = st.error || "";
    $("#ipLog").textContent = (st.log || []).join("\n");
    if (this.plan) {
      for (const [cid, live] of Object.entries(st.components || {})) {
        const row = $(`.comp[data-comp="${cid}"] .c-badge`);
        const c = this.plan.components.find((x) => x.id === cid);
        if (row && c) row.innerHTML = this.badge(c, live);
      }
    }
    if (st.status !== "running" && prev === "running") this.lock(false);
  },
  renderServices(svc) {
    if (!svc) return;
    const configured = this.plan ? !!this.plan.comfy_found : false;
    const dot = (s) => s === "running" ? "on" : s === "starting" ? "mid" : ["exited", "error"].includes(s) ? "err" : "off";
    const comfyBtn = !configured ? "" : svc.comfy === "running" ? `<button type="button" class="btn ghost sm" data-svc="comfy" data-act="restart">Restart</button>`
      : svc.comfy === "starting" ? "" : `<button type="button" class="btn ghost sm" data-svc="comfy" data-act="start">Start</button>`;
    const ollamaBtn = svc.ollama === "running" || svc.ollama === "starting" || svc.ollama === "missing" ? "" : `<button type="button" class="btn ghost sm" data-svc="ollama" data-act="start">Start</button>`;
    const comfyText = svc.comfy === "missing" && !configured ? "Not installed" : SVC_LABEL[svc.comfy] || svc.comfy;
    $("#svcRows").innerHTML = `
      <div class="svc-row"><i class="dot ${dot(svc.comfy)}" aria-hidden="true"></i><div><b>ComfyUI</b><small>${esc(comfyText)}${svc.comfy_error && svc.comfy !== "running" && svc.comfy !== "missing" ? ` · ${esc(svc.comfy_error)}` : ""}</small></div>${comfyBtn}</div>
      <div class="svc-row"><i class="dot ${dot(svc.ollama)}" aria-hidden="true"></i><div><b>Prompt enhancer (Ollama)</b><small>${esc(SVC_LABEL[svc.ollama] || svc.ollama)}</small></div>${ollamaBtn}</div>`;
  },
};

/* ------------------------------------------------------------------ phone access */
const Remote = {
  info: null,
  bind() {
    $("#remoteOn").addEventListener("change", (e) => this.set({ enabled: e.target.checked }));
    $("#remoteReset").addEventListener("click", () => this.set({ reset: true }, "New link made. Phones need to scan the new code."));
    $("#remoteCopy").addEventListener("click", () => { if (this.info && this.info.urls[0]) copyText(this.info.urls[0]).then(() => toast("Link copied", "ok")); });
  },
  async load() {
    try { this.render(await api("/api/remote")); } catch { /* phone or engine stopped */ }
  },
  async set(body, msg) {
    try {
      this.render(await api("/api/remote", { body }));
      if (msg) toast(msg, "ok");
      else if (body.enabled) toast(this.info.running ? "Phone access on" : "Phone access could not start", this.info.running ? "ok" : "error");
    } catch (e) { toast(e.message, "error"); }
  },
  render(info) {
    this.info = info;
    $("#remoteOn").checked = !!info.enabled;
    const show = info.enabled && info.running;
    $("#remoteBox").hidden = !show;
    $("#remoteQr").innerHTML = info.qr || "";
    $("#remoteUrl").textContent = info.urls[0] || "";
    const err = info.enabled && !info.running ? info.error || "Phone access could not start."
      : show && !info.urls.length ? "This PC has no Wi-Fi or network address right now." : "";
    $("#remoteErr").hidden = !err;
    $("#remoteErr").textContent = err;
  },
};

async function init() {
  bind();
  Mask.init();
  Editor.init();
  initDnD();
  const saved = restore();
  try {
    const [meta, gallery] = await Promise.all([api("/api/meta"), api("/api/gallery")]);
    state.meta = meta; state.gallery = gallery;
  } catch (e) { toast(e.message, "error"); }
  await loadPresets();
  if (saved.forms) $$("form.mode, form.tool").forEach((f) => applyValues(f, saved.forms[f.dataset.mode || f.dataset.tool]));
  $(".mask-tools").hidden = !$("#useMask").checked;
  if (saved.style && state.meta.styles.some((s) => s.id === saved.style)) state.style = saved.style;
  if (saved.quality === "turbo" || saved.quality === "standard") state.quality = saved.quality;
  if (saved.aspect && state.meta.aspects[saved.aspect]) state.aspect = saved.aspect;
  if (saved.count) state.count = clamp(+saved.count || 1, 1, 4);
  if (saved.slots) for (const [k, id] of Object.entries(saved.slots)) if (k in state.slots && id) state.slots[k] = state.gallery.find((g) => g.id === id) || null;
  state.current = state.gallery.find((g) => g.id === saved.current) || state.gallery[0] || null;
  if (state.slots.editSource) Mask.load(state.slots.editSource);
  renderImageRows(); renderAllSlots(); renderRecent();
  setTool(["edit", "upscale", "enhance"].includes(saved.tool) ? saved.tool : "edit");
  setMode(["image", "video", "tools"].includes(saved.mode) ? saved.mode : "image");
  setView(saved.view || "studio");
  const s = await refreshStatus();
  if (s && s.phone) {
    if (s.engine === "comfyui" && !s.comfy.ok) toast("The engine on your PC isn't ready yet. Check Ember Studio on the PC.", "warn", { timeout: 9000 });
  } else if (s && s.engine === "comfyui" && !s.comfy.ok && s.services && s.services.comfy === "starting") {
    toast("ComfyUI is starting in the background. Generate is ready in a minute.", "info", { timeout: 8000 });
  } else if (s && s.engine === "comfyui" && !s.comfy.ok && s.setup && !s.setup.configured) {
    toast("The models aren't installed yet. Setup downloads and installs everything for you.", "warn", { timeout: 15000, action: { label: "Open Setup", run: () => setView("setup", { focus: true }) } });
  } else if (s && s.engine === "comfyui" && !s.comfy.ok) {
    toast("ComfyUI isn't running, so nothing can be generated yet.", "warn", { timeout: 12000, action: { label: "Try Demo mode", run: async () => { await api("/api/settings", { body: { engine: "demo" } }); refreshStatus(); toast("Demo mode on: placeholder art, no GPU.", "ok"); } } });
  }
  // resume jobs still running in the engine (page reload)
  try {
    for (const j of await api("/api/jobs")) if (j.status === "queued" || j.status === "running") { state.jobs.set(j.id, j); state.focusJob = j.id; }
    if (activeJobs().length) { updateGenerateButtons(); pollJobs(); }
  } catch { /* ignore */ }
  setInterval(refreshStatus, 15000);
}

document.addEventListener("DOMContentLoaded", init);
