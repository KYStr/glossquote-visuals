import { createMotion, observeMotion } from "../../shared/motion.js";
import {
  CHAPTER_SECONDS,
  CYCLE_SECONDS,
  REFERENCES,
  sceneIndexFromElapsed,
} from "./scene-state.js";

const stage = document.querySelector("[data-stage]");
const poster = stage.querySelector("[data-poster]");
const canvas = stage.querySelector("[data-canvas]");
const pause = document.querySelector("[data-pause]");
const status = document.querySelector("[data-motion-status]");
const dial = document.querySelector("[data-instrument]");
const radios = [...dial.querySelectorAll("input")];
const refCodeEl = document.querySelector("[data-ref-code]");
const calibreEl = document.querySelector("[data-ref-calibre]");
const canWatch = "IntersectionObserver" in window && "ResizeObserver" in window;
const en = document.documentElement.lang === "en";

const labels = en ? {
  still: "Showing a macro horology studio still.",
  starting: "Initializing live WebGPU timepiece movement.",
  reduced: "Reduced motion is on. Switch references to inspect each macro dial still.",
  unavailable: "Live WebGPU rendering is unavailable. Switch references to inspect each macro dial still.",
  running: "Live mechanical seconds sweep and balance wheel oscillation running.",
  paused: "Movement paused. Resume to continue the seconds sweep and studio softbox.",
  pause: "Pause",
} : {
  still: "顯示高階機械腕錶微距靜態劇照。",
  starting: "正在載入即時 WebGPU 機芯動態與掃秒畫面。",
  reduced: "已減少動態，可切換三款典藏型號檢視微距靜圖。",
  unavailable: "即時 WebGPU 畫面目前無法使用，可切換三款典藏型號檢視微距靜圖。",
  running: "正在播放即時中央掃秒針投影與六點鐘擺輪震盪。",
  paused: "已暫停動態。繼續後掃秒針與擺輪將恢復運作。",
  pause: "暫停",
};

const posters = REFERENCES.map((item) => new URL(`${item.file}.webp`, poster.src).href);
let settings = { preset: 0, index: 0 };
let autoCycle = true;
let cycleElapsed = 0;
let cycleFrame = 0;
let lastCycleTick = 0;
let currentPhase = "still";
let paused = false;
let rendered = false;
let pageHiding = false;
let shader;

function showStill(index) {
  if (pageHiding) return;
  const safeIndex = ((index % REFERENCES.length) + REFERENCES.length) % REFERENCES.length;
  const item = REFERENCES[safeIndex];
  const source = posters[safeIndex];
  if (poster.src !== source) poster.src = source;
  poster.alt = en ? item.altEn : item.altZh;
}

function syncSceneUI(index, { updatePoster = !rendered } = {}) {
  const safeIndex = ((index % REFERENCES.length) + REFERENCES.length) % REFERENCES.length;
  const item = REFERENCES[safeIndex];
  stage.dataset.material = String(safeIndex);
  if (refCodeEl) refCodeEl.textContent = item.refCode;
  if (calibreEl) calibreEl.textContent = item.calibre;
  if (radios[safeIndex] && !radios[safeIndex].checked) {
    radios[safeIndex].checked = true;
  }
  if (updatePoster) showStill(safeIndex);
}

function stopCycleLoop() {
  if (cycleFrame) {
    cancelAnimationFrame(cycleFrame);
    cycleFrame = 0;
  }
  lastCycleTick = 0;
}

function startCycleLoop() {
  if (cycleFrame || !autoCycle || paused || currentPhase !== "running") return;
  lastCycleTick = performance.now();
  const tick = (now) => {
    if (!autoCycle || paused || currentPhase !== "running") {
      stopCycleLoop();
      return;
    }
    const dt = Math.min(Math.max((now - lastCycleTick) / 1000, 0), 0.25);
    lastCycleTick = now;
    cycleElapsed = (cycleElapsed + dt) % CYCLE_SECONDS;
    const nextIndex = sceneIndexFromElapsed(cycleElapsed);
    if (nextIndex !== settings.index) {
      settings = { index: nextIndex, preset: nextIndex };
      syncSceneUI(nextIndex, { updatePoster: false });
      motion.setSettings(settings);
    }
    cycleFrame = requestAnimationFrame(tick);
  };
  cycleFrame = requestAnimationFrame(tick);
}

const motion = createMotion({
  supported: Boolean(navigator.gpu) && canWatch,
  initialSettings: settings,
  async initialize(options) {
    shader = await import("./shader.js");
    if (options.signal.aborted) return null;
    return shader.initializeCalibre(canvas, options);
  },
  applySettings(renderer, next) {
    shader.updateCalibre(renderer, next);
  },
  renderState(phase) {
    currentPhase = phase;
    stage.dataset.motion = phase;
    if (phase === "running") rendered = true;
    if (["starting", "unavailable", "reduced"].includes(phase)) rendered = false;
    syncSceneUI(settings.index, { updatePoster: !rendered });
    stage.toggleAttribute("data-rendered", rendered);
    pause.disabled = phase === "reduced" || phase === "unavailable";
    status.textContent = labels[phase];
    if (phase === "running" && autoCycle && !paused) startCycleLoop();
    else stopCycleLoop();
  },
});

for (const radio of radios) {
  radio.addEventListener("change", () => {
    autoCycle = false;
    stopCycleLoop();
    const index = Number(radio.value);
    cycleElapsed = index * CHAPTER_SECONDS;
    settings = { index, preset: index };
    syncSceneUI(index, { updatePoster: true });
    motion.setSettings(settings);
  });
}

pause.addEventListener("click", () => {
  paused = !paused;
  if (paused) stopCycleLoop();
  pause.textContent = paused ? pause.dataset.play : labels.pause;
  pause.setAttribute("aria-pressed", String(paused));
  motion.update({ paused });
});

window.addEventListener("pagehide", () => {
  pageHiding = true;
  stopCycleLoop();
  rendered = false;
  stage.removeAttribute("data-rendered");
});

window.addEventListener("pageshow", () => {
  pageHiding = false;
});

dial.hidden = false;
pause.hidden = !navigator.gpu || !canWatch;
if (canWatch) observeMotion(stage, motion, matchMedia("(prefers-reduced-motion: reduce)"));
else motion.update({ active: true });

// Private Allocation Configurator (Zero native <form> submission)
const atelier = document.querySelector("[data-allocation-atelier]");
const titleEl = document.querySelector("[data-alloc-title]");
const metaEl = document.querySelector("[data-alloc-meta]");
const strapEl = document.querySelector("[data-alloc-strap]");
const extrasEl = document.querySelector("[data-alloc-extras]");
const monogramPreview = document.querySelector("[data-monogram-preview]");
const totalEl = document.querySelector("[data-alloc-total]");
const depositEl = document.querySelector("[data-alloc-deposit]");
const feedbackEl = document.querySelector("[data-alloc-feedback]");
const downloadBtn = document.querySelector("[data-download-allocation]");

const catalog = en ? {
  midnight: { title: "Ref. CM-01 · Midnight Sunray", caseMetal: "904L Brushed Steel", base: 388000, delivery: "Q3 2027" },
  salmon: { title: "Ref. CM-02 · Salmon Guilloché", caseMetal: "18K Rose Gold", base: 468000, delivery: "Q4 2027" },
  meteorite: { title: "Ref. CM-03 · Meteorite Carbon", caseMetal: "Satin DLC Titanium", base: 425000, delivery: "Q3 2027" },
} : {
  midnight: { title: "Ref. CM-01 · 午夜藍太陽紋", caseMetal: "904L 拉絲精鋼", base: 388000, delivery: "2027 第三季" },
  salmon: { title: "Ref. CM-02 · 鮭魚粉機刻紋", caseMetal: "18K 玫瑰金", base: 468000, delivery: "2027 第四季" },
  meteorite: { title: "Ref. CM-03 · 隕石曜黑鍛碳", caseMetal: "霧黑 DLC 鈦金屬", base: 425000, delivery: "2027 第三季" },
};

const strapMap = en ? {
  alligator: { label: "Hand-Stitched Matte Alligator Leather", price: 0 },
  bracelet: { label: "Integrated Chamfered Metal Bracelet", price: 38000 },
  fkm: { label: "Vulcanized Obsidian FKM Sport Strap", price: 0 },
} : {
  alligator: { label: "手工縫製霧面鱷魚皮錶帶", price: 0 },
  bracelet: { label: "一體式手工倒角金屬鍊帶", price: 38000 },
  fkm: { label: "曜黑硫化氟橡膠運動錶帶", price: 0 },
};

const bespokeMap = en ? {
  engrave: { label: "Hand-Engraved Sapphire Caseback", price: 12000 },
  winder: { label: "Solid Walnut Silent Watch Winder", price: 24000 },
  handover: { label: "Private Taipei Salon Handover & Movement Briefing", price: 0 },
} : {
  engrave: { label: "藍寶石透明底蓋手工鐫刻", price: 12000 },
  winder: { label: "實木胡桃木靜音自動上鍊盒", price: 24000 },
  handover: { label: "台北私人沙龍專人交錶與機芯解說", price: 0 },
};

function getAllocationState() {
  const refKey = atelier.querySelector('input[name="ref"]:checked')?.value ?? "midnight";
  const size = atelier.querySelector('input[name="diameter"]:checked')?.value ?? "39.5";
  const strapKey = atelier.querySelector('input[name="strap"]:checked')?.value ?? "alligator";
  const bespokeKeys = [...atelier.querySelectorAll('input[name="bespoke"]:checked')].map((el) => el.value);
  const rawMonogram = atelier.querySelector('input[name="monogram"]')?.value ?? "";
  const monogram = rawMonogram.trim().slice(0, 16);
  const note = atelier.querySelector('textarea[name="note"]')?.value.trim() ?? "";

  const item = catalog[refKey] ?? catalog.midnight;
  const strap = strapMap[strapKey] ?? strapMap.alligator;
  const extrasSum = bespokeKeys.reduce((sum, key) => sum + (bespokeMap[key]?.price ?? 0), 0);
  const total = item.base + strap.price + extrasSum;
  const deposit = Math.round(total * 0.2);

  return { refKey, item, size, strapKey, strap, bespokeKeys, monogram, note, total, deposit };
}

function renderAllocation() {
  if (!atelier) return;
  const s = getAllocationState();
  titleEl.textContent = s.item.title;
  metaEl.textContent = en
    ? `${s.item.caseMetal} · ${s.size} mm Case · Calibre CM-01 · Est. ${s.item.delivery}`
    : `${s.item.caseMetal}｜${s.size} mm 錶徑｜CM-01 自製機芯｜預計交付 ${s.item.delivery}`;
  strapEl.textContent = s.strap.price
    ? `${s.strap.label} (+NT$ ${s.strap.price.toLocaleString("en-US")})`
    : s.strap.label;
  extrasEl.textContent = s.bespokeKeys.length
    ? s.bespokeKeys.map((k) => bespokeMap[k].label).join(en ? " · " : "、")
    : (en ? "Standard Calibre CM-01 chronometer certificate & walnut box" : "含天文台認證證書與標準典藏錶盒");
  monogramPreview.textContent = s.monogram || (en ? "CALIBRE MAISON · NO. 01/50" : "CALIBRE MAISON · 限量編號");
  totalEl.textContent = `NT$ ${s.total.toLocaleString("en-US")}`;
  depositEl.textContent = `NT$ ${s.deposit.toLocaleString("en-US")}`;
}

for (const trigger of document.querySelectorAll("[data-select-ref]")) {
  trigger.addEventListener("click", () => {
    const key = trigger.dataset.selectRef;
    const radio = atelier?.querySelector(`input[name="ref"][value="${key}"]`);
    if (radio) {
      radio.checked = true;
      renderAllocation();
    }
    const idx = REFERENCES.findIndex((r) => r.key === key);
    if (idx >= 0) {
      autoCycle = false;
      stopCycleLoop();
      settings = { index: idx, preset: idx };
      syncSceneUI(idx, { updatePoster: true });
      motion.setSettings(settings);
    }
  });
}

if (atelier) {
  atelier.addEventListener("change", renderAllocation);
  atelier.addEventListener("input", renderAllocation);
  renderAllocation();
}

if (downloadBtn) {
  downloadBtn.addEventListener("click", () => {
    const s = getAllocationState();
    const lines = en ? [
      "CALIBRE MAISON — Private Allocation Specification (Concept Horology Brand)",
      "==========================================================================",
      `Reference: ${s.item.title} (${s.item.caseMetal})`,
      `Calibre: In-house CM-01 · 28,800 vph · 72h Power Reserve · +-2 s/d`,
      `Case Diameter: ${s.size} mm`,
      `Strap / Bracelet: ${s.strap.label}${s.strap.price ? ` (+NT$ ${s.strap.price.toLocaleString("en-US")})` : ""}`,
      `Bespoke Finishes: ${s.bespokeKeys.length ? s.bespokeKeys.map((k) => bespokeMap[k].label).join(", ") : "Standard chronometer box"}`,
      `Caseback Engraving: ${s.monogram || "None"}`,
      `Indicative Allocation Total: NT$ ${s.total.toLocaleString("en-US")}`,
      `Indicative 20% Deposit Reference: NT$ ${s.deposit.toLocaleString("en-US")}`,
      `Estimated Window: ${s.item.delivery}`,
      `Collector Notes: ${s.note || "None"}`,
      "",
      "Notice: CALIBRE MAISON is a concept haute horlogerie showcase. Downloaded locally; no order or payment occurred.",
    ] : [
      "恆軸時計 CALIBRE MAISON — 私人訂製配額規格單（概念製錶品牌示範）",
      "==========================================================================",
      `典藏型號：${s.item.title}（${s.item.caseMetal}）`,
      `搭載機芯：自製 CM-01 自動上鍊機芯｜28,800 vph｜72 小時動力儲存｜日差 ±2 秒`,
      `錶殼直徑：${s.size} mm`,
      `錶帶配置：${s.strap.label}${s.strap.price ? `（+NT$ ${s.strap.price.toLocaleString("en-US")}）` : ""}`,
      `私密客製加選：${s.bespokeKeys.length ? s.bespokeKeys.map((k) => bespokeMap[k].label).join("、") : "標準天文台認證證書與典藏盒"}`,
      `底蓋鐫刻字樣：${s.monogram || "無"}`,
      `示意配額總計：NT$ ${s.total.toLocaleString("en-US")}`,
      `20% 配額訂金參考：NT$ ${s.deposit.toLocaleString("en-US")}`,
      `預計交付視窗：${s.item.delivery}`,
      `腕圍與交錶備註：${s.note || "無"}`,
      "",
      "聲明：恆軸時計為概念高級製錶商業示範網站，本配置單僅於本機離線匯出，未傳送任何個資或進行線上收款。",
    ];
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "calibre-maison-allocation.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    feedbackEl.textContent = en
      ? "Allocation specification saved locally (calibre-maison-allocation.txt). No order was submitted."
      : "已於本機匯出私人配額規格單（calibre-maison-allocation.txt），未進行任何線上送出。";
  });
}
