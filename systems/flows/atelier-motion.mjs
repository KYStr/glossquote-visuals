// node systems/flows/atelier-motion.mjs [forma ridge patch sillage bonbon turbine stillroom]
// GQ_ART_WIDTH=390 or 1440 selects a viewport. GQ_LIVE=1 runs read-only
// against Visuals and keeps the evidence separate from local QA.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { atelier, runSuite, selectRun } from './edition-art.mjs';

export function atelierRun(args, env) {
  const selected = selectRun(args.length ? args : atelier, env.GQ_ART_WIDTH);
  assert(selected.slugs.every(slug => atelier.includes(slug)), 'Expected a slug from ' + atelier.join(', '));
  const live = env.GQ_LIVE === '1';
  const output = resolve(import.meta.dirname, '../../.runs/atelier', live ? 'motion-live' : 'motion');
  return {selected, options:{live, output}};
}

if (import.meta.main) {
  const {selected, options} = atelierRun(process.argv.slice(2), process.env);
  await runSuite(selected, options);
}
