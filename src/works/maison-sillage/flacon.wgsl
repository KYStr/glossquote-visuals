  // O(1) Analytic Optical Glass Perfume Flacon, Sunlit Travertine Caustics & Atomized Sillage Mist.
  // Zero loops -> silky 60fps on 5-year-old integrated-GPU office laptops.
  // All smoothstep(e0, e1, x) strictly satisfy e0 < e1 per WGSL spec.
  // preset: 0 = No. 04 Neroli Solaire, 1 = No. 11 Figue Fumée, 2 = No. 19 Cèdre Blanc.
  let scaleMin = min(aspect, 1.0);
  let wp = (uv - vec2f(0.5, 0.5)) * vec2f(aspect / scaleMin, -1.0 / scaleMin);
  let edIdx = i32(clamp(floor(preset + 0.5), 0.0, 2.0));

  // Per-edition architectural sunlight + deep shadow + jewel-toned elixir palettes (linear PBR space).
  var wallShade = vec3f(0.24, 0.19, 0.15);
  var wallSun = vec3f(0.96, 0.82, 0.64);
  var stoneShade = vec3f(0.17, 0.135, 0.105);
  var stoneSun = vec3f(0.76, 0.64, 0.50);
  var liqDeep = vec3f(0.36, 0.11, 0.010);
  var liqGlow = vec3f(1.32, 0.66, 0.11);
  var causticCol = vec3f(2.10, 1.16, 0.28);
  var mistCol = vec3f(1.24, 1.10, 0.88);
  var metalDark = vec3f(0.09, 0.06, 0.025);
  var metalMid = vec3f(0.68, 0.46, 0.20);
  var metalHi = vec3f(1.75, 1.44, 0.92);
  var capBase = vec3f(0.032, 0.024, 0.020);
  var accentInk = vec3f(0.54, 0.24, 0.06);

  if (edIdx == 1) {
    // No. 11 Figue Fumée: warm Roman-dusk rose-terracotta beam & deep plum-cognac elixir
    wallShade = vec3f(0.22, 0.145, 0.135);
    wallSun = vec3f(0.92, 0.64, 0.50);
    stoneShade = vec3f(0.15, 0.10, 0.095);
    stoneSun = vec3f(0.68, 0.46, 0.37);
    liqDeep = vec3f(0.22, 0.022, 0.038);
    liqGlow = vec3f(1.04, 0.24, 0.18);
    causticCol = vec3f(2.05, 0.58, 0.36);
    mistCol = vec3f(1.20, 0.94, 0.82);
    metalDark = vec3f(0.08, 0.045, 0.032);
    metalMid = vec3f(0.52, 0.28, 0.18);
    metalHi = vec3f(1.52, 1.04, 0.74);
    capBase = vec3f(0.024, 0.017, 0.019);
    accentInk = vec3f(0.46, 0.12, 0.11);
  } else if (edIdx == 2) {
    // No. 19 Cèdre Blanc: crisp morning architectural stone & crystalline botanical sage elixir
    wallShade = vec3f(0.19, 0.22, 0.205);
    wallSun = vec3f(0.84, 0.89, 0.82);
    stoneShade = vec3f(0.135, 0.155, 0.145);
    stoneSun = vec3f(0.64, 0.68, 0.62);
    liqDeep = vec3f(0.075, 0.20, 0.11);
    liqGlow = vec3f(0.62, 0.94, 0.58);
    causticCol = vec3f(1.05, 1.62, 0.96);
    mistCol = vec3f(1.08, 1.18, 1.08);
    metalDark = vec3f(0.08, 0.09, 0.095);
    metalMid = vec3f(0.46, 0.50, 0.52);
    metalHi = vec3f(1.58, 1.66, 1.72);
    capBase = vec3f(0.030, 0.042, 0.038);
    accentInk = vec3f(0.12, 0.28, 0.19);
  }

  // Dramatic architectural window sunbeam slashing diagonally down-right across wall, bottle & plinth!
  let sunShift = sin(time * 0.35) * 0.04;
  let diagU = wp.x * 0.64 + wp.y * 0.77 - sunShift;
  let beamLeft = smoothstep(-0.42, -0.14, diagU);
  let beamRight = 1.0 - smoothstep(0.16, 0.44, diagU);
  let windowBeam = beamLeft * beamRight;
  // Crisp soft architectural window mullion shadow bar
  let mullion = 1.0 - exp(-pow((diagU + 0.08) / 0.045, 2.0)) * 0.34;
  let sunFactor = clamp(windowBeam * mullion, 0.0, 1.0);

  // 1. Warm Venetian plaster architectural wall with subtle limewash trowel patina.
  let plaster = 0.96 + 0.04 * sin(wp.x * 14.0 + sin(wp.y * 11.0) * 1.4) * cos(wp.y * 17.0);
  let wallVert = smoothstep(-0.22, 0.48, wp.y);
  var color = mix(wallShade, wallSun, 0.12 + 0.88 * sunFactor) * plaster * (0.90 + 0.10 * wallVert);
  let bgVig = 1.0 - smoothstep(0.45, 1.12, length(wp * vec2f(0.80, 1.05))) * 0.32;
  color *= bgVig;

  // 2. Honed Travertine Stone Plinth with perspective horizontal strata, grounded glass shadow & crisp caustics!
  let plinthTopY = -0.212;
  let plinthEdgeY = -0.372;
  let onPlinth = 1.0 - smoothstep(plinthTopY - 0.002, plinthTopY + 0.002, wp.y);
  if (onPlinth > 0.001) {
    let depthT = clamp((plinthTopY - wp.y) / (plinthTopY - plinthEdgeY), 0.0, 1.0);
    // Perspective-foreshortened sedimentary stone strata (zero waffle grid!)
    let pZ = 1.0 / max(plinthTopY - wp.y + 0.055, 0.01);
    let strata = 0.93 + 0.07 * sin(pZ * 5.2 + 0.7 * sin(wp.x * 4.5)) * (0.75 + 0.25 * cos(pZ * 13.5 - wp.x * 3.0));
    let fineSand = 0.97 + 0.03 * sin(wp.x * 110.0 + pZ * 24.0);
    let deckCol = mix(stoneShade, stoneSun, 0.18 + 0.82 * sunFactor) * strata * fineSand * (0.85 + 0.15 * depthT);
    let wallCrease = smoothstep(0.0, 0.036, plinthTopY - wp.y);
    var stoneCol = deckCol * (0.68 + 0.32 * wallCrease);

    // Shaded vertical front apron of stone plinth
    let apronMask = 1.0 - smoothstep(plinthEdgeY - 0.002, plinthEdgeY + 0.002, wp.y);
    let apronStrata = 0.92 + 0.08 * sin(wp.y * 140.0 + sin(wp.x * 5.0) * 1.1);
    let apronCol = stoneShade * (0.58 + 0.22 * sunFactor) * apronStrata;
    stoneCol = mix(stoneCol, apronCol, apronMask);
    let edgeCatch = exp(-pow((wp.y - plinthEdgeY) * 280.0, 2.0)) * (0.28 + 0.72 * sunFactor);
    stoneCol += wallSun * edgeCatch * 0.36;

    // Grounded contact AO + sculpted directional glass shadow stretching right across the travertine!
    let bShP = vec2f((wp.x - 0.155) / 0.27, (wp.y + 0.285) / 0.056);
    let bottleCast = exp(-dot(bShP, bShP) * 1.45) * (1.0 - apronMask) * smoothstep(-0.18, 0.04, wp.x) * 0.56;
    let bAoP = vec2f((wp.x + 0.065) / 0.162, (wp.y + 0.268) / 0.017);
    let bottleAO = exp(-dot(bAoP, bAoP) * 2.6) * (1.0 - apronMask) * 0.80;

    let cShP = vec2f((wp.x + 0.285) / 0.105, (wp.y + 0.282) / 0.025);
    let capCast = exp(-dot(cShP, cShP) * 1.75) * (1.0 - apronMask) * 0.58;
    let cAoP = vec2f((wp.x + 0.375) / 0.060, (wp.y + 0.282) / 0.013);
    let capAO = exp(-dot(cAoP, cAoP) * 3.2) * (1.0 - apronMask) * 0.84;

    stoneCol *= (1.0 - clamp(bottleCast + bottleAO + capCast + capAO, 0.0, 0.88));

    // Razor-crisp Focused Refracted Glass Caustics shining RIGHT INSIDE the bottle's cast shadow!
    let caX = (wp.x - 0.255 - sunShift * 0.50) / 0.185;
    let caY = (wp.y + 0.290) / 0.046;
    let caEnv = exp(-(caX * caX * 1.25 + caY * caY * 1.45)) * (1.0 - apronMask) * smoothstep(0.065, 0.12, wp.x);
    let uC = wp.x * 28.0 - time * 0.45;
    let vC = wp.y * 68.0 + time * 0.28;
    let arc1 = exp(-pow((caY - 0.24 * sin(caX * 3.6 - time * 0.95)) * 4.2, 2.0));
    let arc2 = exp(-pow((caY + 0.22 * cos(caX * 4.4 + time * 0.78) + 0.18) * 5.0, 2.0));
    let rippleF = pow(clamp(0.5 + 0.5 * sin(uC + 1.5 * sin(vC * 0.55 - time * 1.1)), 0.0, 1.0), 4.0);
    let rimBeam = exp(-pow((abs(caY) - 0.48) * 6.5, 2.0)) * 0.55;
    stoneCol += causticCol * caEnv * (0.20 + 0.78 * arc1 + 0.58 * arc2 + 0.48 * rippleF + rimBeam);

    color = mix(color, stoneCol, onPlinth);
  }

  // 3. Heavy Matte-Obsidian Cylindrical Magnetic Cap Resting on Left Plinth (center = (-0.375, -0.232)).
  let capC = vec2f(-0.375, -0.232);
  let cp = wp - capC;
  let capW = 0.054;
  let capH = 0.052;
  let capD = length(max(abs(cp) - vec2f(capW - 0.006, capH - 0.006), vec2f(0.0))) - 0.006;
  let capMask = 1.0 - smoothstep(-0.0018, 0.0018, capD);
  if (capMask > 0.001) {
    let cxNorm = clamp(cp.x / capW, -1.0, 1.0);
    let cylN = sqrt(max(1.0 - cxNorm * cxNorm, 0.04));
    let sideLight = smoothstep(-0.9, 0.65, -cxNorm + 0.25) * 0.65 + pow(max(1.0 - abs(cxNorm + 0.36) * 3.4, 0.0), 2.8) * 0.95;
    let rimRight = pow(max(cxNorm, 0.0), 4.5) * 0.42;
    var capCol = capBase * (0.35 + 1.45 * cylN * (0.28 + 0.72 * sideLight)) + wallSun * (sideLight * 0.08 + rimRight * 0.14);
    let topEdge = 1.0 - smoothstep(0.0, 0.007, abs(cp.y - capH));
    let baseRing = 1.0 - smoothstep(0.001, 0.0085, abs(cp.y + capH - 0.005));
    capCol += wallSun * topEdge * 0.28;
    capCol = mix(capCol, mix(metalDark, metalHi, 0.30 + 0.70 * sideLight), baseRing * 0.88);
    color = mix(color, capCol, capMask);
  }

  // 4. Machined Glass Shoulder & Brushed Metallic Fine-Mist Atomizer Head (center x = -0.065).
  let bx = -0.065;
  let neckP = wp - vec2f(bx, 0.174);
  let neckD = length(max(abs(neckP) - vec2f(0.046, 0.015), vec2f(0.0))) - 0.005;
  let neckMask = 1.0 - smoothstep(-0.0016, 0.0016, neckD);
  if (neckMask > 0.001) {
    let nx = clamp(neckP.x / 0.051, -1.0, 1.0);
    let glassRim = pow(abs(nx), 2.2);
    let neckCol = mix(color * 0.82 + wallSun * 0.18, vec3f(1.42, 1.38, 1.28), glassRim * 0.78 + exp(-pow((nx + 0.45) * 5.0, 2.0)) * 0.72);
    color = mix(color, neckCol, neckMask * 0.90);
  }

  let atomP = wp - vec2f(bx, 0.224);
  let atomW = 0.036;
  let atomH = 0.040;
  let atomD = length(max(abs(atomP) - vec2f(atomW - 0.004, atomH - 0.004), vec2f(0.0))) - 0.004;
  let atomMask = 1.0 - smoothstep(-0.0015, 0.0015, atomD);
  if (atomMask > 0.001) {
    let ax = clamp(atomP.x / atomW, -1.0, 1.0);
    let specBand = exp(-pow((ax + 0.36) * 4.8, 2.0)) + exp(-pow((ax - 0.58) * 7.5, 2.0)) * 0.52;
    let fineBrush = 0.90 + 0.10 * sin(atomP.y * 420.0);
    let collarGroove = 1.0 - exp(-pow((atomP.y + 0.012) * 320.0, 2.0)) * 0.72;
    var aCol = mix(metalDark, metalMid, (0.24 + 0.76 * sqrt(max(1.0 - ax * ax, 0.04))) * fineBrush) * collarGroove;
    aCol += metalHi * specBand * 0.82;
    aCol += metalHi * (1.0 - smoothstep(0.0, 0.006, abs(atomP.y - atomH))) * 0.52;
    let nozP = wp - vec2f(bx + 0.025, 0.238);
    let nozRing = 1.0 - smoothstep(0.007, 0.009, length(nozP));
    let nozHole = 1.0 - smoothstep(0.0032, 0.0048, length(nozP));
    aCol = mix(aCol, metalHi * 0.9, nozRing * 0.70);
    aCol = mix(aCol, vec3f(0.015, 0.015, 0.018), nozHole);
    color = mix(color, aCol, atomMask);
  }

  // 5. Heavy-Bottom Architectural Glass Perfume Flacon (center = (-0.065, -0.052)).
  let bp = wp - vec2f(bx, -0.052);
  let flaconW = 0.154;
  let flaconH = 0.214;
  let flaconD = length(max(abs(bp) - vec2f(flaconW - 0.020, flaconH - 0.020), vec2f(0.0))) - 0.020;
  let flaconMask = 1.0 - smoothstep(-0.0018, 0.0018, flaconD);
  if (flaconMask > 0.001) {
    let innerW = 0.126;
    let innerH = 0.166;
    let innerD = length(max(abs(vec2f(bp.x, bp.y - 0.022)) - vec2f(innerW - 0.012, innerH - 0.012), vec2f(0.0))) - 0.012;
    let inCavity = 1.0 - smoothstep(-0.002, 0.002, innerD);

    // Crystal wall refraction subtly shifts wall luminosity + crisp dark edge refraction
    var glassCol = color * vec3f(0.88, 0.90, 0.89) + wallSun * 0.14;

    // Gentle animated perfume liquid meniscus inside the inner glass chamber!
    let wave = 0.0048 * sin(bp.x * 24.0 + time * 1.85) + 0.0020 * cos(bp.x * 42.0 - time * 2.35);
    let liqTopY = 0.126 + wave;
    let inLiquid = inCavity * (1.0 - smoothstep(liqTopY - 0.003, liqTopY + 0.003, bp.y));

    let tubeMask = (1.0 - smoothstep(0.0026, 0.0046, abs(bp.x - 0.002 * sin(bp.y * 8.0))))
      * smoothstep(-0.145, -0.138, bp.y) * (1.0 - smoothstep(0.188, 0.195, bp.y));
    glassCol = mix(glassCol, wallSun * 0.92, tubeMask * 0.28);

    // Jewel-like backlit Beer-Lambert perfume elixir shading!
    if (inLiquid > 0.001) {
      let edgeThick = pow(clamp(abs(bp.x) / innerW, 0.0, 1.0), 2.0);
      let vertGrad = smoothstep(-0.155, liqTopY, bp.y);
      let sunThrough = exp(-pow((bp.x + 0.032 - sunShift * 0.4) / 0.088, 2.0));
      var lCol = mix(liqDeep, liqGlow, 0.20 + 0.65 * sunThrough + 0.22 * vertGrad) * (1.0 - edgeThick * 0.56);
      // Bright sparkling liquid meniscus highlight rim
      let menRim = exp(-pow((bp.y - liqTopY) * 230.0, 2.0));
      lCol += (liqGlow * 1.15 + vec3f(0.72)) * menRim * 0.95;
      lCol = mix(lCol, lCol * 1.24 + vec3f(0.12), tubeMask * 0.34);
      glassCol = mix(glassCol, lCol, inLiquid * 0.96);
    }

    // Extra-thick optical crystal base with vivid internal total-reflection amber/crystal prism band!
    let inBase = 1.0 - smoothstep(-0.148, -0.136, bp.y);
    if (inBase > 0.001) {
      let baseGlow = exp(-pow((bp.y + 0.166) * 56.0, 2.0)) * (0.52 + 0.48 * cos(bp.x * 16.0));
      let baseDark = exp(-pow((bp.y + 0.196) * 105.0, 2.0)) * 0.72;
      let bottomRim = exp(-pow((bp.y + 0.208) * 220.0, 2.0)) * 0.85;
      let baseBody = mix(stoneShade * 0.65 + liqDeep * 0.45, causticCol * 0.55 + stoneSun * 0.45, 0.48);
      glassCol = mix(glassCol, baseBody * (1.0 - baseDark) + causticCol * baseGlow * 0.62 + wallSun * bottomRim, inBase * 0.94);
    }

    // High-contrast vertical optical crystal bevel pillars + dark Fresnel glass edge framing!
    let leftBevel = exp(-pow((bp.x + 0.136) / 0.010, 2.0)) * (1.0 - smoothstep(0.185, 0.210, abs(bp.y)));
    let leftInner = exp(-pow((bp.x + 0.114) / 0.006, 2.0)) * (1.0 - smoothstep(0.175, 0.205, abs(bp.y)));
    let rightBevel = exp(-pow((bp.x - 0.136) / 0.009, 2.0)) * (1.0 - smoothstep(0.185, 0.210, abs(bp.y)));
    let shoulderSpec = exp(-pow((bp.y - 0.198) / 0.007, 2.0)) * (1.0 - smoothstep(0.11, 0.145, abs(bp.x)));
    let glassEdge = smoothstep(-0.014, -0.001, flaconD);
    glassCol *= (1.0 - glassEdge * 0.64);
    let paneRefl = exp(-pow((bp.x * 0.82 - bp.y * 0.56 + 0.05 - sunShift * 0.6) / 0.038, 2.0)) * 0.20;
    glassCol += vec3f(1.38, 1.34, 1.26) * (leftBevel * 0.86 + rightBevel * 0.58 + shoulderSpec * 0.72 + paneRefl);
    glassCol += causticCol * leftInner * 0.45;

    // 6. Tactile Embossed Ivory Cotton Apothecary Label (centered on bottle front).
    let lp = bp - vec2f(0.0, 0.004);
    let labW = 0.094;
    let labH = 0.088;
    let labD = max(abs(lp.x) - labW, abs(lp.y) - labH);
    let labShD = max(abs(lp.x - 0.006) - labW, abs(lp.y + 0.007) - labH);
    let labShadow = 1.0 - smoothstep(-0.002, 0.009, labShD);
    glassCol *= (1.0 - labShadow * 0.36);

    let labMask = 1.0 - smoothstep(-0.0014, 0.0014, labD);
    if (labMask > 0.001) {
      let paperGrain = 0.96 + 0.04 * sin(lp.x * 320.0) * cos(lp.y * 280.0);
      let paperLight = 0.86 + 0.16 * smoothstep(-labW, labW, -lp.x + 0.02);
      var labCol = vec3f(0.95, 0.91, 0.84) * paperGrain * paperLight;
      let borderD = abs(max(abs(lp.x) - (labW - 0.011), abs(lp.y) - (labH - 0.011)));
      let borderMask = 1.0 - smoothstep(0.0008, 0.0020, borderD);
      labCol = mix(labCol, accentInk * 0.70, borderMask * 0.80);
      let sealDot = 1.0 - smoothstep(0.0065, 0.0082, length(lp - vec2f(0.0, 0.044)));
      let barTop = 1.0 - smoothstep(-0.0008, 0.0008, max(abs(lp.x) - 0.056, abs(lp.y - 0.014) - 0.0036));
      let barMid = 1.0 - smoothstep(-0.0008, 0.0008, max(abs(lp.x) - 0.038, abs(lp.y + 0.004) - 0.0020));
      let barRule = 1.0 - smoothstep(-0.0008, 0.0008, max(abs(lp.x) - 0.064, abs(lp.y + 0.026) - 0.0010));
      let barFoot = 1.0 - smoothstep(-0.0008, 0.0008, max(abs(lp.x) - 0.030, abs(lp.y + 0.048) - 0.0018));
      let inkMask = max(max(barTop, barMid * 0.72), max(barRule * 0.45, barFoot * 0.60));
      labCol = mix(labCol, vec3f(0.075, 0.062, 0.054), inkMask);
      labCol = mix(labCol, accentInk, sealDot);
      glassCol = mix(glassCol, labCol, labMask);
    }

    color = mix(color, glassCol, flaconMask);
  }

  // 7. Silky Luminous Sunlit Atomized Fragrance Mist Plume (Sillage) — zero dashed lines!
  let spCycle = fract((time + 1.0) / 6.0);
  let spRise = smoothstep(0.0, 0.22, spCycle);
  let spFade = 1.0 - smoothstep(0.76, 1.0, spCycle);
  let spLife = spRise * spFade;

  let nozzleOrigin = vec2f(bx + 0.030, 0.238);
  let mp = wp - nozzleOrigin;
  // Conical spray trajectory angled gently upward-right into the diagonal sunlit beam
  let sprayAlong = mp.x * 0.92 + mp.y * 0.39;
  let sprayCross = -mp.x * 0.39 + mp.y * 0.92;
  let reach = 0.08 + 0.48 * smoothstep(0.0, 0.74, spCycle);
  let coneWidth = 0.010 + max(sprayAlong, 0.0) * 0.38;
  let coneEnv = smoothstep(-0.004, 0.028, sprayAlong) * (1.0 - smoothstep(reach * 0.45, reach, sprayAlong))
    * exp(-pow(sprayCross / max(coneWidth, 0.01), 2.0) * 1.45);
  // Concentrated fine jet core right as mist exits the nozzle
  let jetCore = smoothstep(-0.002, 0.014, sprayAlong) * (1.0 - smoothstep(0.04, 0.16, sprayAlong))
    * exp(-pow(sprayCross / (0.006 + max(sprayAlong, 0.0) * 0.16), 2.0) * 1.8) * 0.85;

  // Multi-frequency silky organic billowing mist vapor (non-periodic irrational ratios)
  let mu = vec2f(sprayAlong * 6.5 - time * 0.92, sprayCross * 7.8 - sin(sprayAlong * 5.2 - time * 0.55) * 0.65);
  let v1 = sin(mu.x * 1.9 + 1.3 * cos(mu.y * 2.3 + time * 0.45)) * cos(mu.y * 2.1 - mu.x * 1.1);
  let v2 = sin(mu.x * 4.3 - mu.y * 3.7 + 0.9 * sin(mu.y * 3.1 - time * 0.6)) * 0.48;
  let v3 = cos(mu.x * 7.1 + mu.y * 6.4 - time * 0.8) * 0.24;
  let mistTex = smoothstep(-0.22, 1.12, v1 + v2 + v3 + 0.52);
  let mistDensity = (coneEnv * mistTex * 0.72 + jetCore * 0.58) * spLife;

  // Soft scattered circular backlit Tyndall light motes (isotropic, never dashed!)
  let sp1 = wp * 26.0 - vec2f(time * 0.72, time * 0.31);
  let sp2 = wp * 39.0 - vec2f(time * 0.95, time * 0.42);
  let moteA = pow(max(sin(sp1.x) * sin(sp1.y), 0.0), 14.0);
  let moteB = pow(max(cos(sp2.x + sp2.y * 0.5) * cos(sp2.y - sp2.x * 0.5), 0.0), 16.0);
  let motes = (moteA * 0.7 + moteB * 0.9) * coneEnv * spLife;

  let litMist = mix(mistCol, causticCol * 0.55 + vec3f(0.82), 0.28 + 0.42 * sunFactor);
  color = mix(color, litMist, clamp(mistDensity, 0.0, 0.76));
  color += (wallSun * 1.5 + causticCol * 0.45) * motes * 0.85;

  // Fine medium-format daylight film grain.
  let grain = fract(sin(dot(uv * viewport, vec2f(12.9898, 78.233)) + fract(time) * 17.0) * 43758.5453) - 0.5;
  color += vec3f(grain * 0.008);

  // ACES Filmic tone mapping -> linear light output.
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e2 = 0.14;
  let mapped = clamp((color * (a * color + b)) / (color * (c * color + d) + e2), vec3f(0.0), vec3f(1.0));
  return vec4f(mapped, 1.0);
