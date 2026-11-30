import { defineShader, registerShader, wgsl } from "shaders/std";
import { initializeStandalone } from "../../shared/standalone.js";
import calibre from "./calibre.wgsl?raw";

const id = "calibre-maison-timepiece";
const timepiece = registerShader(defineShader({
  name: "CalibreMaisonTimepiece",
  animatedTime: { speed: "clockSpeed" },
  props: { preset: { default: 0 }, clockSpeed: { default: 1 } },
  paint: wgsl(calibre),
}));

function renderSize(width, height) {
  // Bound both axes so desktop and tall mobile viewports stay smooth on integrated GPUs.
  const scale = Math.min(0.65, 720 / Math.max(width, height, 1));
  return {
    width: Math.max(2, Math.round(width * scale)),
    height: Math.max(2, Math.round(height * scale)),
  };
}

export async function initializeCalibre(canvas, options) {
  const renderer = await initializeStandalone(canvas, [
    { id, type: timepiece.name, props: { preset: options.settings.preset } },
  ], { ...options, ...renderSize(options.width, options.height) });
  if (!renderer) return null;
  return {
    ...renderer,
    resize(width, height) {
      const size = renderSize(width, height);
      renderer.resize(size.width, size.height);
    },
  };
}

export function updateCalibre(renderer, { preset }) {
  renderer.update(id, { preset });
}
