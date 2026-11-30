import { createMotion, observeMotion } from "../../shared/motion.js";
import {
  CHAPTER_SECONDS,
  CYCLE_SECONDS,
  EDITIONS,
  sceneIndexFromElapsed,
} from "./scene-state.js";

const stage = document.querySelector("[data-stage]");
const poster = stage.querySelector("[data-poster]");
const canvas = stage.querySelector("[data-canvas]");
const pause = document.querySelector("[data-pause]");
const status = document.querySelector("[data-motion-status]");
const dial = document.querySelector("[data-instrument]");
const radios = [...dial.querySelectorAll("input")];
const batchEl = document.querySelector("[data-edition-batch]");
const notesEl = document.querySelector("[data-edition-notes]");
const canWatch = "IntersectionObserver" in window && "ResizeObserver" in window;
const en = document.documentElement.lang === "en";

const labels = en ? {
  still: "Showing a sunlit perfume flacon gallery still.",
  starting: "Initializing live WebGPU glass caustics and mist.",
  reduced: "Reduced motion is on. Switch editions to inspect each sunlit flacon still.",
  unavailable: "Live WebGPU rendering is unavailable. Switch editions to inspect each sunlit flacon still.",
  running: "Live glass caustics, liquid meniscus and atomized sillage mist running.",
  paused: "Motion paused. Resume to continue the mist bloom and drifting caustics.",
  pause: "Pause",
} : {
  still: "顯示日光厚底香水瓶靜態藝廊劇照。",
  starting: "正在載入即時 WebGPU 玻璃焦散與日光香霧實景。",
  reduced: "已減少動態，可切換三款典藏香精檢視靜態瓶身劇照。",
  unavailable: "即時 WebGPU 畫面目前無法使用，可切換三款典藏香精檢視靜態瓶身劇照。",
  running: "正在播放即時厚底玻璃焦散、液面微瀾與噴頭香霧。",
  paused: "已暫停動態。繼續後香霧與焦散光紋將恢復流動。",
  pause: "暫停",
};

const posters = EDITIONS.map((item) => new URL(`${item.file}.webp`, poster.src).href);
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
  const safeIndex = ((index % EDITIONS.length) + EDITIONS.length) % EDITIONS.length;
  const item = EDITIONS[safeIndex];
  const source = posters[safeIndex];
  if (poster.src !== source) poster.src = source;
  poster.alt = en ? item.altEn : item.altZh;
}

function syncSceneUI(index, { updatePoster = !rendered } = {}) {
  const safeIndex = ((index % EDITIONS.length) + EDITIONS.length) % EDITIONS.length;
  const item = EDITIONS[safeIndex];
  stage.dataset.material = String(safeIndex);
  if (batchEl) batchEl.textContent = item.batch;
  if (notesEl) notesEl.textContent = item.notes;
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
    return shader.initializeFlacon(canvas, options);
  },
  applySettings(renderer, next) {
    shader.updateFlacon(renderer, next);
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

// Interactive Multi-SKU Atelier Bag & Gift Engraving Boutique Flow (Zero native <form>)
const SKU = en ? {
  "neroli-50": { name: "No. 04 Neroli Solaire", spec: "50 ml · Extrait de Parfum 24%", price: 6400 },
  "neroli-100": { name: "No. 04 Neroli Solaire", spec: "100 ml · Extrait de Parfum 24%", price: 9200 },
  "figue-50": { name: "No. 11 Figue Fumée", spec: "50 ml · Extrait de Parfum 24%", price: 6600 },
  "figue-100": { name: "No. 11 Figue Fumée", spec: "100 ml · Extrait de Parfum 24%", price: 9500 },
  "cedre-50": { name: "No. 19 Cèdre Blanc", spec: "50 ml · Extrait de Parfum 24%", price: 6400 },
  "cedre-100": { name: "No. 19 Cèdre Blanc", spec: "100 ml · Extrait de Parfum 24%", price: 9200 },
  "coffret": { name: "Atelier Discovery Coffret", spec: "3 × 10 ml Travel Sprays + Voucher", price: 2680 },
} : {
  "neroli-50": { name: "No. 04 澄光苦橙 Neroli Solaire", spec: "50 ml｜24% 精萃淡香精", price: 6400 },
  "neroli-100": { name: "No. 04 澄光苦橙 Neroli Solaire", spec: "100 ml｜24% 精萃淡香精", price: 9200 },
  "figue-50": { name: "No. 11 煙燻無花果 Figue Fumée", spec: "50 ml｜24% 精萃淡香精", price: 6600 },
  "figue-100": { name: "No. 11 煙燻無花果 Figue Fumée", spec: "100 ml｜24% 精萃淡香精", price: 9500 },
  "cedre-50": { name: "No. 19 雪松白苔 Cèdre Blanc", spec: "50 ml｜24% 精萃淡香精", price: 6400 },
  "cedre-100": { name: "No. 19 雪松白苔 Cèdre Blanc", spec: "100 ml｜24% 精萃淡香精", price: 9200 },
  "coffret": { name: "三香探索試香禮盒 Discovery Coffret", spec: "3 × 10 ml 隨行瓶＋正裝折抵券", price: 2680 },
};

const RIBBONS = en ? {
  alabaster: "Alabaster Raw Silk & Ivory Wax",
  terracotta: "Terracotta Linen & Amber Wax",
  cedar: "Deep Cedar Velvet & Gold Wax",
} : {
  alabaster: "雪白生絲緞帶＋象牙封蠟",
  terracotta: "赤陶亞麻緞帶＋琥珀封蠟",
  cedar: "深雪松絲絨帶＋燙金封蠟",
};

const FREE_SHIPPING_THRESHOLD = 6000;
const SHIPPING_FEE = 220;
const MAX_QTY_PER_SKU = 10;

const bagState = new Map([["neroli-50", 1]]);

const bagCountEls = [...document.querySelectorAll("[data-bag-count]")];
const bagListEl = document.querySelector("[data-bag-list]");
const bagItemsLabel = document.querySelector("[data-bag-items-label]");
const bagArea = document.querySelector("[data-bag-area]");
const shipMeter = document.querySelector("[data-shipping-meter]");
const ribbonSummaryEl = document.querySelector("[data-summary-ribbon]");
const monogramSummaryEl = document.querySelector("[data-summary-monogram]");
const shippingValEl = document.querySelector("[data-summary-shipping]");
const subtotalEl = document.querySelector("[data-summary-subtotal]");
const totalEl = document.querySelector("[data-summary-total]");
const feedbackEl = document.querySelector("[data-bag-feedback]");
const downloadBtn = document.querySelector("[data-download-order]");

function getBagSnapshot() {
  const items = [];
  let count = 0;
  let subtotal = 0;
  for (const [skuId, qty] of bagState.entries()) {
    const info = SKU[skuId];
    if (!info || qty <= 0) continue;
    items.push({ skuId, ...info, qty, lineTotal: info.price * qty });
    count += qty;
    subtotal += info.price * qty;
  }
  const shipping = count === 0 ? 0 : (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE);
  const total = subtotal + shipping;
  const ribbonKey = bagArea?.querySelector('input[name="ribbon"]:checked')?.value ?? "alabaster";
  const ribbon = RIBBONS[ribbonKey] ?? RIBBONS.alabaster;
  const monogram = (bagArea?.querySelector('input[name="monogram"]')?.value ?? "").trim().toUpperCase().slice(0, 6);
  const cardNote = (bagArea?.querySelector('textarea[name="card"]')?.value ?? "").trim();
  return { items, count, subtotal, shipping, total, ribbon, monogram, cardNote };
}

function renderBag() {
  const s = getBagSnapshot();
  for (const el of bagCountEls) el.textContent = String(s.count);
  if (bagItemsLabel) {
    bagItemsLabel.textContent = en ? `${s.count} item${s.count === 1 ? "" : "s"}` : `共 ${s.count} 件`;
  }

  if (bagListEl) {
    bagListEl.textContent = "";
    if (!s.items.length) {
      const p = document.createElement("p");
      p.className = "bag-empty";
      p.textContent = en
        ? "Your atelier bag is currently empty. Add any fragrance or the Discovery Coffret above."
        : "目前選香袋尚未加入品項，請於上方挑選任一典藏香精或探索試香禮盒。";
      bagListEl.append(p);
    } else {
      for (const item of s.items) {
        const li = document.createElement("li");
        li.className = "bag-item";

        const infoDiv = document.createElement("div");
        const titleP = document.createElement("p");
        titleP.className = "bag-item-title";
        titleP.textContent = item.name;
        const subP = document.createElement("p");
        subP.className = "bag-item-sub";
        subP.textContent = `${item.spec} · NT$ ${item.lineTotal.toLocaleString("en-US")}`;
        infoDiv.append(titleP, subP);

        const ctrl = document.createElement("div");
        ctrl.className = "qty-controls";

        const dec = document.createElement("button");
        dec.type = "button";
        dec.className = "qty-btn";
        dec.textContent = "−";
        dec.setAttribute("aria-label", en ? `Decrease quantity of ${item.name}` : `減少 ${item.name} 數量`);
        dec.addEventListener("click", () => {
          const next = item.qty - 1;
          if (next <= 0) bagState.delete(item.skuId);
          else bagState.set(item.skuId, next);
          renderBag();
        });

        const val = document.createElement("span");
        val.className = "qty-val";
        val.textContent = String(item.qty);

        const inc = document.createElement("button");
        inc.type = "button";
        inc.className = "qty-btn";
        inc.textContent = "+";
        inc.setAttribute("aria-label", en ? `Increase quantity of ${item.name}` : `增加 ${item.name} 數量`);
        inc.addEventListener("click", () => {
          if (item.qty < MAX_QTY_PER_SKU) {
            bagState.set(item.skuId, item.qty + 1);
            renderBag();
          }
        });

        const rem = document.createElement("button");
        rem.type = "button";
        rem.className = "remove-btn";
        rem.textContent = en ? "Remove" : "移除";
        rem.addEventListener("click", () => {
          bagState.delete(item.skuId);
          renderBag();
        });

        ctrl.append(dec, val, inc, rem);
        li.append(infoDiv, ctrl);
        bagListEl.append(li);
      }
    }
  }

  const remaining = Math.max(FREE_SHIPPING_THRESHOLD - s.subtotal, 0);
  const unlocked = s.count > 0 && remaining === 0;
  if (shipMeter) {
    shipMeter.dataset.unlocked = String(unlocked);
    if (s.count === 0) {
      shipMeter.textContent = en
        ? "Complimentary chilled courier delivery on orders of NT$ 6,000 or more."
        : "單筆滿 NT$ 6,000 即享恆溫專盒免運禮遇。";
    } else if (unlocked) {
      shipMeter.textContent = en
        ? "Unlocked: Complimentary chilled courier & 2 × 2 ml seasonal sample vials."
        : "已達門檻：享恆溫專盒免運與 2 支 2 ml 季節針管試香禮遇。";
    } else {
      shipMeter.textContent = en
        ? `Add NT$ ${remaining.toLocaleString("en-US")} more for complimentary courier delivery.`
        : `再加選 NT$ ${remaining.toLocaleString("en-US")} 即可享恆溫專盒免運禮遇。`;
    }
  }

  if (ribbonSummaryEl) ribbonSummaryEl.textContent = s.ribbon;
  if (monogramSummaryEl) monogramSummaryEl.textContent = s.monogram || (en ? "No engraving" : "無瓶身刻字");
  if (shippingValEl) {
    shippingValEl.textContent = s.count === 0
      ? "—"
      : (s.shipping === 0 ? (en ? "Complimentary" : "免費禮遇") : `NT$ ${s.shipping}`);
  }
  if (subtotalEl) subtotalEl.textContent = `NT$ ${s.subtotal.toLocaleString("en-US")}`;
  if (totalEl) totalEl.textContent = `NT$ ${s.total.toLocaleString("en-US")}`;
}

function addSkuToBag(skuId, editionIndex) {
  if (!SKU[skuId]) return;
  const current = bagState.get(skuId) ?? 0;
  bagState.set(skuId, Math.min(current + 1, MAX_QTY_PER_SKU));
  renderBag();
  if (feedbackEl) {
    feedbackEl.textContent = en
      ? `Added ${SKU[skuId].name} (${SKU[skuId].spec}) to your atelier bag.`
      : `已加入「${SKU[skuId].name}（${SKU[skuId].spec}）」至選香袋。`;
  }
  if (typeof editionIndex === "number" && editionIndex >= 0 && editionIndex < EDITIONS.length) {
    autoCycle = false;
    stopCycleLoop();
    settings = { index: editionIndex, preset: editionIndex };
    syncSceneUI(editionIndex, { updatePoster: true });
    motion.setSettings(settings);
  }
}

for (const card of document.querySelectorAll("[data-scent-card]")) {
  const scentKey = card.dataset.scentCard;
  const editionIdx = EDITIONS.findIndex((e) => e.key === scentKey);
  const addBtn = card.querySelector("[data-add-scent]");
  addBtn?.addEventListener("click", () => {
    const size = card.querySelector('input[type="radio"]:checked')?.value ?? "50";
    addSkuToBag(`${scentKey}-${size}`, editionIdx);
  });
}

document.querySelector("[data-add-coffret]")?.addEventListener("click", () => {
  addSkuToBag("coffret");
});

if (bagArea) {
  bagArea.addEventListener("change", renderBag);
  bagArea.addEventListener("input", renderBag);
}
renderBag();

if (downloadBtn) {
  downloadBtn.addEventListener("click", () => {
    const s = getBagSnapshot();
    if (!s.items.length) {
      feedbackEl.textContent = en
        ? "Please add at least one fragrance before exporting your boutique order sheet."
        : "請先於上方加入至少一件香氛或探索禮盒，再下載訂購清單。";
      return;
    }
    const itemLines = s.items.map((it) =>
      `  - ${it.name} (${it.spec}) × ${it.qty} = NT$ ${it.lineTotal.toLocaleString("en-US")}`
    );
    const lines = en ? [
      "MAISON SILLAGE — Boutique Atelier Order Sheet (Concept Parfumerie)",
      "==================================================================",
      "Selected Fragrances:",
      ...itemLines,
      "",
      `Gift Presentation: ${s.ribbon}`,
      `Complimentary Bottle Monogram: ${s.monogram || "None"}`,
      `Handwritten Card Note: ${s.cardNote || "None"}`,
      `Merchandise Subtotal: NT$ ${s.subtotal.toLocaleString("en-US")}`,
      `Chilled Courier Delivery: ${s.shipping === 0 ? "Complimentary" : `NT$ ${s.shipping}`}`,
      `Indicative Order Total: NT$ ${s.total.toLocaleString("en-US")}`,
      "",
      "Notice: MAISON SILLAGE is a concept luxury perfumery showcase. Saved locally; no payment or checkout occurred.",
    ] : [
      "凝香室 MAISON SILLAGE — 精品選香袋離線訂購清單（概念香氛品牌示範）",
      "==================================================================",
      "已選香氛品項：",
      ...itemLines,
      "",
      `免費贈禮包裝：${s.ribbon}`,
      `免費瓶身縮寫刻字：${s.monogram || "無"}`,
      `手寫禮卡留言：${s.cardNote || "無"}`,
      `商品小計：NT$ ${s.subtotal.toLocaleString("en-US")}`,
      `恆溫專盒配送：${s.shipping === 0 ? "免運禮遇" : `NT$ ${s.shipping}`}`,
      `示意訂購總計：NT$ ${s.total.toLocaleString("en-US")}`,
      "",
      "聲明：凝香室 MAISON SILLAGE 為高級香氛電商示範網站，本清單僅於本機離線下載，未傳送任何個資或線上扣款。",
    ];
    const blob = new Blob([lines.join("\n") + "\n"], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "maison-sillage-order-sheet.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    feedbackEl.textContent = en
      ? "Order sheet saved locally (maison-sillage-order-sheet.txt). No checkout occurred."
      : "已於本機匯出選香袋訂購清單（maison-sillage-order-sheet.txt），未進行任何線上結帳。";
  });
}
