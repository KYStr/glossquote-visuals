import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CHAPTER_SECONDS as CM_CHAPTER_SECONDS,
  CYCLE_SECONDS as CM_CYCLE_SECONDS,
  REFERENCES,
  sceneIndexFromElapsed as cmSceneIndex,
} from "../src/works/calibre-maison/scene-state.js";
import {
  CHAPTER_SECONDS as MS_CHAPTER_SECONDS,
  CYCLE_SECONDS as MS_CYCLE_SECONDS,
  EDITIONS,
  sceneIndexFromElapsed as msSceneIndex,
} from "../src/works/maison-sillage/scene-state.js";

const root = resolve(import.meta.dirname, "..");

test("V020 calibre-maison and V021 maison-sillage scene-state cycles advance through all 3 modes cleanly", () => {
  assert.equal(CM_CYCLE_SECONDS, 18);
  assert.equal(CM_CHAPTER_SECONDS, 6);
  assert.equal(REFERENCES.length, 3);
  assert.equal(cmSceneIndex(2), 0);
  assert.equal(cmSceneIndex(9), 1);
  assert.equal(cmSceneIndex(16), 2);
  assert.equal(cmSceneIndex(20), 0);
  assert.match(REFERENCES[0].refCode, /CM-01/);
  assert.match(REFERENCES[1].refCode, /CM-02/);
  assert.match(REFERENCES[2].refCode, /CM-03/);

  assert.equal(MS_CYCLE_SECONDS, 18);
  assert.equal(MS_CHAPTER_SECONDS, 6);
  assert.equal(EDITIONS.length, 3);
  assert.equal(msSceneIndex(2), 0);
  assert.equal(msSceneIndex(9), 1);
  assert.equal(msSceneIndex(16), 2);
  assert.equal(msSceneIndex(20), 0);
  assert.match(EDITIONS[0].batch, /NEROLI SOLAIRE/);
  assert.match(EDITIONS[1].batch, /FIGUE FUMÉE/);
  assert.match(EDITIONS[2].batch, /CÈDRE BLANC/);
});

test("V020 and V021 enforce O(1) zero-loop WGSL, valid smoothstep order, single scene state, pause freeze, and pagehide guard", () => {
  const works = [
    { slug: "calibre-maison", wgsl: "calibre.wgsl", markers: [/refIdx == 1/, /refIdx == 2/, /secAng/, /rubyMask/] },
    { slug: "maison-sillage", wgsl: "flacon.wgsl", markers: [/edIdx == 1/, /edIdx == 2/, /causticCol/, /mistDensity/] },
  ];

  for (const { slug, wgsl, markers } of works) {
    const shaderCode = readFileSync(resolve(root, "src/works", slug, wgsl), "utf8");
    assert.doesNotMatch(shaderCode, /\bfor\s*\(/, `${slug}/${wgsl} must stay O(1) with zero loops`);
    for (const marker of markers) {
      assert.match(shaderCode, marker, `${slug}/${wgsl} missing expected feature ${marker}`);
    }
    // Verify numeric literal smoothstep(e0, e1, ...) strictly obeys e0 < e1 per WGSL spec.
    for (const match of shaderCode.matchAll(/smoothstep\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,/g)) {
      const e0 = Number(match[1]);
      const e1 = Number(match[2]);
      assert.ok(e0 < e1, `${slug}/${wgsl} has invalid smoothstep(${e0}, ${e1}, ...) where e0 >= e1`);
    }

    const js = readFileSync(resolve(root, "src/works", slug, "page.js"), "utf8");
    const shaderJs = readFileSync(resolve(root, "src/works", slug, "shader.js"), "utf8");
    assert.match(js, /let settings = \{ preset: 0, index: 0 \};/);
    assert.match(js, /if \(paused\) stopCycleLoop\(\);/);
    assert.match(js, /if \(pageHiding\) return;/);
    assert.match(shaderJs, /props:\s*\{\s*preset:\s*\{\s*default:\s*0\s*\}/);
    assert.match(shaderJs, /Math\.max\(width,\s*height,\s*1\)/);
  }
});

test("V020 and V021 guard 320px/390px viewports, forbid native <form>, and ship 3 distinct baked posters each", () => {
  const specs = [
    { slug: "calibre-maison", files: ["midnight.webp", "salmon.webp", "meteorite.webp"] },
    { slug: "maison-sillage", files: ["neroli.webp", "figue.webp", "cedre.webp"] },
  ];

  for (const { slug, files } of specs) {
    const css = readFileSync(resolve(root, "src/works", slug, "page.css"), "utf8");
    assert.doesNotMatch(css, /grid-template-columns:\s*1fr\s*;/, `${slug}/page.css must use minmax(0, 1fr)`);
    assert.match(css, /width:\s*100%;[\s\S]{0,60}max-width:\s*100%;[\s\S]{0,60}min-width:\s*0;/);
    assert.match(css, /@media\s*\(max-width:\s*640px\)[\s\S]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /@media\s*\(max-width:\s*360px\)[\s\S]*max-height:\s*148px/);

    for (const prefix of ["works", "en/works"]) {
      const html = readFileSync(resolve(root, prefix, slug, "index.html"), "utf8");
      assert.doesNotMatch(html, /<form\b/i, `${prefix}/${slug}/index.html must not contain a native <form>`);
      for (const file of files) {
        assert.match(html, new RegExp(`media/${slug}/${file}`), `${prefix}/${slug}/index.html must reference ${file}`);
      }
    }

    const hashes = new Set();
    for (const file of files) {
      const fullPath = resolve(root, "public/media", slug, file);
      assert.equal(existsSync(fullPath), true, `Missing ${fullPath}`);
      const bytes = readFileSync(fullPath);
      assert.ok(bytes.length > 5000, `${slug}/${file} should be a valid non-empty image`);
      hashes.add(createHash("sha256").update(bytes).digest("hex"));
    }
    assert.equal(hashes.size, 3, `${slug} must ship 3 distinct baked posters`);
    assert.equal(existsSync(resolve(root, "public/media", slug, "cover.webp")), true);
    assert.equal(existsSync(resolve(root, "public/media", slug, "icon.png")), true);
  }
});
