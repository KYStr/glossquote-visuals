import { defineShader, registerShader, wgsl } from "shaders/std";
import { initializeStandalone } from "../../shared/standalone.js";
import flacon from "./flacon.wgsl?raw";

const id = "maison-sillage-flacon";
const perfume = registerShader(defineShader({
  name: "MaisonSillageFlacon",
  animatedTime: { speed: "clockSpeed" },
  props: { preset: { default: 0 }, clockSpeed: { default: 1 } },
  paint: wgsl(flacon),
}));

function renderSize(width, height) {
  // Bound both axes so desktop and tall mobile viewports stay smooth on integrated GPUs.
  const scale = Math.min(0.65, 720 / Math.max(width, height, 1));
  return {
    width: Math.max(2, Math.round(width * scale)),
    height: Math.max(2, Math.round(height * scale)),
  };
}

export async function initializeFlacon(canvas, options) {
  const renderer = await initializeStandalone(canvas, [
    { id, type: perfume.name, props: { preset: options.settings.preset } },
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

export function updateFlacon(renderer, { preset }) {
  renderer.update(id, { preset });
}
