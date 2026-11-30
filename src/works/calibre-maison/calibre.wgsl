  // O(1) Analytic Haute Horlogerie Macro Studio Shader for V020 CALIBRE MAISON.
  // Zero loops -> silky 60fps on 5-year-old integrated-GPU office laptops.
  // All smoothstep(e0, e1, x) strictly satisfy e0 < e1 per WGSL spec.
  // preset: 0 = Ref. 01 Midnight Sunray (904L Steel), 1 = Ref. 02 Salmon Guilloché (18K Rose Gold), 2 = Ref. 03 Meteorite Carbon (DLC Titanium).
  let scaleMin = min(aspect, 1.0);
  let wp = (uv - vec2f(0.5, 0.5)) * vec2f(aspect / scaleMin, -1.0 / scaleMin);
  let refIdx = i32(clamp(floor(preset + 0.5), 0.0, 2.0));

  let TAU = 6.28318530;
  let r = length(wp);
  let ang = atan2(wp.y, wp.x);

  // Smooth sweeping studio softbox key-light direction.
  let lightAng = 2.18 + sin(time * 0.42) * 0.36;
  let lightDir = vec2f(cos(lightAng), sin(lightAng));
  let rimDir = vec2f(-lightDir.x, -lightDir.y);

  // Per-reference high-contrast linear studio PBR palettes.
  var metalBase = vec3f(0.27, 0.30, 0.35);
  var metalSpec = vec3f(1.62, 1.70, 1.84);
  var metalDark = vec3f(0.018, 0.022, 0.030);
  var dialDark = vec3f(0.010, 0.032, 0.095);
  var dialMid = vec3f(0.038, 0.118, 0.305);
  var dialSpec = vec3f(0.32, 0.58, 1.05);
  var handBright = vec3f(1.48, 1.54, 1.64);
  var handShade = vec3f(0.075, 0.095, 0.135);
  var secCol = vec3f(0.18, 0.52, 1.32);
  var bgDark = vec3f(0.005, 0.007, 0.012);
  var bgGlow = vec3f(0.020, 0.036, 0.072);
  var arTint = vec3f(0.22, 0.48, 0.98);

  if (refIdx == 1) {
    // Ref. 02: 18K Rose Gold & Copper-Salmon Clous-de-Paris Guilloché
    metalBase = vec3f(0.46, 0.25, 0.15);
    metalSpec = vec3f(1.78, 1.22, 0.84);
    metalDark = vec3f(0.045, 0.018, 0.010);
    dialDark = vec3f(0.22, 0.092, 0.062);
    dialMid = vec3f(0.56, 0.275, 0.195);
    dialSpec = vec3f(1.08, 0.68, 0.48);
    handBright = vec3f(0.16, 0.28, 0.56);
    handShade = vec3f(0.018, 0.030, 0.072);
    secCol = vec3f(1.18, 0.82, 0.48);
    bgDark = vec3f(0.009, 0.006, 0.005);
    bgGlow = vec3f(0.048, 0.024, 0.016);
    arTint = vec3f(0.95, 0.62, 0.40);
  } else if (refIdx == 2) {
    // Ref. 03: Satin DLC Titanium & Geometric Widmanstätten Meteorite
    metalBase = vec3f(0.078, 0.085, 0.098);
    metalSpec = vec3f(0.68, 0.72, 0.80);
    metalDark = vec3f(0.008, 0.009, 0.012);
    dialDark = vec3f(0.014, 0.016, 0.022);
    dialMid = vec3f(0.095, 0.105, 0.125);
    dialSpec = vec3f(0.46, 0.50, 0.58);
    handBright = vec3f(1.52, 1.18, 0.68);
    handShade = vec3f(0.16, 0.11, 0.055);
    secCol = vec3f(1.48, 1.04, 0.46);
    bgDark = vec3f(0.005, 0.006, 0.008);
    bgGlow = vec3f(0.032, 0.028, 0.022);
    arTint = vec3f(0.76, 0.64, 0.44);
  }

  // 1. Deep velvet studio cyclorama backdrop with soft directional key light.
  let bgGrad = exp(-length(wp - vec2f(-0.36, 0.32)) * 1.85) * 0.85 + exp(-length(wp - vec2f(0.46, -0.32)) * 2.15) * 0.32;
  let vignette = 1.0 - smoothstep(0.32, 0.96, length(wp * vec2f(0.85, 1.15))) * 0.55;
  var color = (bgDark + bgGlow * bgGrad) * vignette;

  // Grounded studio drop shadow behind watch case & lugs.
  let shadowOff = wp - vec2f(0.024, -0.028);
  let caseShadow = exp(-max(length(shadowOff) - 0.355, 0.0) * 14.0) * 0.82;
  color *= (1.0 - caseShadow);

  // 2. Integrated strap / bracelet stubs extending cleanly behind lugs (top & bottom).
  let ax = abs(wp.x);
  let ay = abs(wp.y);
  let strapW = 0.156 - max(ay - 0.38, 0.0) * 0.08;
  let strapD = max(ax - strapW, 0.315 - ay);
  let strapMask = 1.0 - smoothstep(-0.0025, 0.0025, strapD);
  if (strapMask > 0.001) {
    let cylShade = sqrt(max(1.0 - pow(wp.x / max(strapW, 0.01), 2.0) * 0.72, 0.04));
    var strapCol = vec3f(0.02, 0.022, 0.028);
    if (refIdx == 0) {
      // High-contrast brushed 904L steel 3-link integrated bracelet with polished center links.
      let linkPhase = fract(ay * 12.0);
      let linkSeam = smoothstep(0.0, 0.09, linkPhase) * (1.0 - smoothstep(0.91, 1.0, linkPhase));
      let centerLink = 1.0 - smoothstep(0.050, 0.054, ax);
      let sideGroove = 1.0 - exp(-pow((ax - 0.052) * 320.0, 2.0)) * 0.75;
      let linkCurve = 0.45 + 0.55 * sin(linkPhase * 3.14159265);
      let brGrain = 0.90 + 0.10 * sin(wp.x * 260.0);
      let sideCol = mix(metalDark, metalBase * 0.95, cylShade * linkCurve * brGrain);
      let centerSpec = pow(max(0.5 + 0.5 * sin(ay * 68.0 + lightAng), 0.0), 3.0);
      let centerCol = mix(metalDark * 0.9, metalBase * 1.15, cylShade * 0.75) + metalSpec * centerSpec * 0.45;
      strapCol = mix(sideCol, centerCol, centerLink) * (0.20 + 0.80 * linkSeam) * sideGroove;
    } else if (refIdx == 1) {
      // Hand-stitched dark espresso alligator leather strap with ecru saddle stitch.
      let scales = 0.78 + 0.22 * sin(wp.x * 58.0 + sin(wp.y * 44.0) * 1.4) * cos(wp.y * 62.0);
      let stitch = (1.0 - smoothstep(0.002, 0.0045, abs(ax - (strapW - 0.018))))
        * smoothstep(0.25, 0.55, sin(wp.y * 195.0));
      strapCol = vec3f(0.068, 0.036, 0.024) * cylShade * scales;
      strapCol = mix(strapCol, vec3f(0.72, 0.58, 0.44), stitch * 0.78);
    } else {
      // Matte vulcanized FKM obsidian sport strap with recessed center channel.
      let rib = smoothstep(0.048, 0.056, ax);
      let ribEdge = exp(-pow((ax - 0.052) * 300.0, 2.0));
      let micro = 0.92 + 0.08 * sin(wp.y * 220.0);
      strapCol = vec3f(0.022, 0.024, 0.028) * cylShade * (0.72 + 0.28 * rib) * micro + vec3f(0.035) * ribEdge;
    }
    let underCase = smoothstep(0.34, 0.43, ay);
    color = mix(color, strapCol * (0.28 + 0.72 * underCase), strapMask);
  }

  // 3. Sculpted tapered architectural lugs (4 horns emerging seamlessly from case).
  let lugT = clamp((ay - 0.28) / 0.195, 0.0, 1.0);
  let lugOuterX = mix(0.242, 0.194, lugT);
  let lugInnerX = mix(0.154, 0.156, lugT);
  let lugD = max(max(ax - lugOuterX, lugInnerX - ax), max(ay - 0.468, 0.24 - ay));
  let lugMask = 1.0 - smoothstep(-0.0025, 0.0025, lugD);
  let radDir = wp / max(r, 1e-4);
  let keyDot = dot(radDir, lightDir);
  let rimDot = dot(radDir, rimDir);
  if (lugMask > 0.001) {
    let bevelOuter = 1.0 - smoothstep(0.001, 0.017, abs(ax - lugOuterX));
    let bevelInner = 1.0 - smoothstep(0.001, 0.013, abs(ax - lugInnerX));
    let tipFade = 1.0 - smoothstep(0.34, 0.468, ay);
    let lugSideLight = smoothstep(-0.35, 0.55, keyDot);
    let brush = 0.88 + 0.12 * sin(wp.x * 460.0);
    var lugCol = mix(metalDark, metalBase, (0.22 + 0.74 * lugSideLight) * brush) * (0.48 + 0.52 * tipFade);
    lugCol += metalSpec * (bevelOuter * (0.28 + 0.72 * lugSideLight) + bevelInner * 0.42) * 0.92;
    color = mix(color, lugCol, lugMask);
  }

  // 4. 3 o'clock Fluted Screw-Down Crown + Architectural Crown Guards.
  let guardX = wp.x - 0.355;
  let guardEnv = 0.042 * exp(-pow((ay - 0.068) / 0.032, 2.0));
  let guardD = max(guardX - guardEnv, max(-guardX - 0.03, ay - 0.115));
  let guardMask = 1.0 - smoothstep(-0.0025, 0.0025, guardD);
  if (guardMask > 0.001) {
    let gLit = 0.32 + 0.68 * smoothstep(-0.1, 0.1, wp.y * lightDir.y + 0.03);
    color = mix(color, mix(metalDark, metalBase, gLit) + metalSpec * 0.14, guardMask);
  }

  let crP = wp - vec2f(0.394, 0.0);
  let crRound = length(max(abs(crP) - vec2f(0.026, 0.048), vec2f(0.0))) - 0.009;
  let crownMask = (1.0 - smoothstep(-0.002, 0.002, crRound)) * step(0.345, wp.x);
  if (crownMask > 0.001) {
    let cyShade = sqrt(max(1.0 - pow(crP.y / 0.058, 2.0), 0.04));
    let flute = 0.5 + 0.5 * cos(crP.y * 290.0);
    let fluteLit = pow(flute, 2.0) * (0.35 + 0.65 * smoothstep(-0.06, 0.06, crP.y));
    let capBevel = smoothstep(0.018, 0.034, crP.x);
    var crCol = mix(metalDark, metalBase, (0.24 + 0.68 * cyShade) * (0.45 + 0.55 * flute));
    crCol += metalSpec * fluteLit * 0.56 * (1.0 - capBevel * 0.5);
    crCol = mix(crCol, metalDark * 1.4 + metalSpec * 0.32 * cyShade, capBevel * 0.65);
    color = mix(color, crCol, crownMask);
  }

  // 5. Multi-Stepped Metallic Watch Case & Bezel (r <= 0.370) with high-contrast studio reflections.
  let outerCaseMask = 1.0 - smoothstep(0.367, 0.371, r);
  if (outerCaseMask > 0.001) {
    // High-contrast studio light + dark reflection cards on brushed metal!
    let anisoBezel = pow(abs(cos(ang - lightAng)), 3.6) * 0.90 + pow(abs(cos(ang - lightAng + 0.62)), 18.0) * 0.52;
    let darkCard = 1.0 - 0.45 * pow(abs(sin(ang - lightAng)), 3.0);
    let circBrush = 0.88 + 0.12 * sin(r * 980.0 + sin(ang * 14.0) * 0.4);

    // Outer polished bevel (0.350..0.370)
    let outerRefl = smoothstep(-0.35, 0.88, keyDot) * 0.85 + pow(max(rimDot, 0.0), 3.2) * 0.52;
    let outerBevelCol = mix(metalDark, metalSpec * 0.96, outerRefl);

    // Wide satin-brushed flat bezel (0.308..0.350)
    var flatBezelCol = mix(metalDark, metalBase * 1.12, (0.20 + 0.80 * anisoBezel) * circBrush) * darkCard;
    flatBezelCol += metalSpec * pow(abs(cos(ang - lightAng)), 22.0) * 0.68;

    // Inner steep polished rehaut (0.290..0.308)
    let rehautLit = smoothstep(-0.32, 0.78, -keyDot) * 0.82 + pow(max(keyDot, 0.0), 5.0) * 0.62;
    let rehautCol = mix(metalDark * 0.75, metalSpec * 0.95, rehautLit);

    var bezelCol = outerBevelCol;
    bezelCol = mix(bezelCol, flatBezelCol, 1.0 - smoothstep(0.348, 0.353, r));
    bezelCol = mix(bezelCol, rehautCol, 1.0 - smoothstep(0.305, 0.310, r));
    let edge1 = exp(-pow((r - 0.350) * 290.0, 2.0)) * (0.35 + 0.65 * max(keyDot, 0.0));
    let edge2 = exp(-pow((r - 0.308) * 320.0, 2.0)) * (0.35 + 0.65 * max(-keyDot, 0.0));
    bezelCol += metalSpec * (edge1 * 0.85 + edge2 * 0.72);

    color = mix(color, bezelCol, outerCaseMask);
  }

  // 6. Luxury Dial Surface (r <= 0.292).
  let dialMask = 1.0 - smoothstep(0.289, 0.293, r);
  if (dialMask > 0.001) {
    var dialCol = dialDark;
    if (refIdx == 0) {
      // Midnight Sunray: velvet cobalt dial with crisp double-lobe hourglass radial sheen.
      let sunrayBroad = pow(abs(cos(ang - lightAng)), 4.6);
      let sunrayTight = pow(abs(cos(ang - lightAng)), 26.0);
      let radialGrain = 0.87 + 0.13 * sin(ang * 260.0 + sin(r * 40.0) * 0.3);
      let radialDepth = 1.0 - smoothstep(0.05, 0.29, r) * 0.38;
      dialCol = mix(dialDark, dialMid, (0.20 + 0.80 * sunrayBroad) * radialGrain) * radialDepth;
      dialCol += dialSpec * sunrayTight * 0.68 * radialGrain;
    } else if (refIdx == 1) {
      // Salmon Guilloché: satin outer track + crisp Clous-de-Paris diamond guilloché medallion.
      let g1 = abs(sin((wp.x + wp.y) * 195.0));
      let g2 = abs(sin((wp.x - wp.y) * 195.0));
      let pyramid = g1 * g2;
      let rosette = 0.5 + 0.5 * sin(r * 180.0 + sin(ang * 24.0) * 1.3);
      let guillocheMask = 1.0 - smoothstep(0.228, 0.236, r);
      let sheen = pow(abs(cos(ang - lightAng)), 3.2) * 0.72 + 0.28;
      let centerCol = mix(dialDark, dialMid, 0.32 + 0.68 * pyramid * (0.65 + 0.35 * rosette)) * (0.72 + 0.42 * sheen);
      let sparkle = pow(max(pyramid * sheen, 0.0), 4.0) * 0.62;
      let trackCol = mix(dialDark * 1.1, dialMid * 0.90, 0.40 + 0.50 * pow(abs(cos(ang - lightAng)), 3.0))
        * (0.93 + 0.07 * sin(r * 900.0));
      dialCol = mix(trackCol, centerCol + dialSpec * sparkle, guillocheMask);
      let ringGroove = exp(-pow((r - 0.232) * 320.0, 2.0));
      dialCol = mix(dialCol, dialDark * 0.45, ringGroove * 0.80);
    } else {
      // Meteorite Carbon: crisp straight-edged Gibeon Widmanstätten intersecting octahedral crystal plates!
      let u1 = wp.x * 0.966 + wp.y * 0.259;
      let v1 = -wp.x * 0.259 + wp.y * 0.966;
      let u2 = wp.x * 0.500 + wp.y * 0.866;
      let v2 = -wp.x * 0.866 + wp.y * 0.500;
      let u3 = wp.x * 0.500 - wp.y * 0.866;
      let v3 = wp.x * 0.866 + wp.y * 0.500;

      // Discrete straight octahedral kamacite/taenite bands with razor boundaries.
      let id1 = floor(u1 * 26.0 + 0.35 * floor(v1 * 9.0));
      let id2 = floor(u2 * 31.0 - 0.42 * floor(v2 * 11.0));
      let id3 = floor(u3 * 22.0 + 0.28 * floor(v3 * 8.0));
      let h1 = fract(sin(id1 * 127.1 + 31.7) * 43758.5453);
      let h2 = fract(sin(id2 * 269.5 + 17.3) * 43758.5453);
      let h3 = fract(sin(id3 * 419.2 + 53.1) * 43758.5453);

      // Select dominant crystal plate per pixel (straight overlapping geometric lamellae).
      let p1 = step(0.46, h1);
      let p2 = step(0.50, h2) * (1.0 - p1);
      let p3 = 1.0 - max(p1, p2);

      // Each crystal axis reflects studio light at a distinct metallic angle + fine etched striations.
      let lit1 = (0.18 + 0.82 * pow(abs(cos(lightAng - 0.26)), 3.0)) * (0.86 + 0.14 * sin(v1 * 340.0));
      let lit2 = (0.18 + 0.82 * pow(abs(cos(lightAng - 1.32)), 3.0)) * (0.86 + 0.14 * sin(v2 * 380.0));
      let lit3 = (0.18 + 0.82 * pow(abs(cos(lightAng - 2.38)), 3.0)) * (0.86 + 0.14 * sin(v3 * 310.0));
      let val = clamp(p1 * lit1 * (0.55 + 0.45 * h1) + p2 * lit2 * (0.48 + 0.52 * h2) + p3 * lit3 * (0.35 + 0.55 * h3), 0.0, 1.0);
      // Thin bright taenite crystalline boundary lines between bands.
      let bEdge1 = exp(-pow(abs(fract(u1 * 26.0 + 0.35 * floor(v1 * 9.0)) - 0.5) - 0.48, 2.0) * 600.0) * p1;
      let bEdge2 = exp(-pow(abs(fract(u2 * 31.0 - 0.42 * floor(v2 * 11.0)) - 0.5) - 0.48, 2.0) * 600.0) * p2;
      dialCol = mix(dialDark, dialMid * 1.45, val) + dialSpec * (pow(val, 2.8) * 0.52 + (bEdge1 + bEdge2) * 0.16);
    }

    // Soft rehaut inner wall cast shadow around dial perimeter.
    let innerShadow = smoothstep(0.252, 0.292, r);
    dialCol *= (1.0 - innerShadow * 0.58);

    // Subtle engraved minute-track chapter ring.
    let trackLine = exp(-pow((r - 0.264) * 420.0, 2.0)) * 0.35;
    dialCol += metalSpec * trackLine * 0.22;

    // 7. 60 Crisp Precision Minute Ticks (O(1) modular polar angle).
    let step60 = TAU / 60.0;
    let idx60 = round(ang / step60);
    let dAng60 = ang - idx60 * step60;
    let isFive = step(abs(idx60 - round(idx60 / 5.0) * 5.0), 0.1);
    let tickHalfW = mix(0.0014, 0.0025, isFive);
    let tickIn = mix(0.270, 0.265, isFive);
    let tickD = max(abs(dAng60) * r - tickHalfW, max(tickIn - r, r - 0.282));
    let tickMask = 1.0 - smoothstep(-0.0012, 0.0012, tickD);
    dialCol = mix(dialCol, mix(metalBase, metalSpec, 0.62), tickMask * mix(0.55, 0.94, isFive));

    // 8. 12 Zaratsu-Faceted Applied Baton Hour Indices (double baton at 12, open at 6).
    let step12 = TAU / 12.0;
    let idx12 = round(ang / step12);
    let dAng12 = ang - idx12 * step12;
    let isTwelve = step(abs(wp.x), 0.045) * step(0.16, wp.y);
    let isSix = step(abs(wp.x), 0.065) * step(wp.y, -0.14);

    let batonTan = dAng12 * r;
    let batonShadow = 1.0 - smoothstep(-0.002, 0.004,
      max(abs(batonTan - 0.003) - 0.0068, max(0.208 - (r - 0.003), (r - 0.003) - 0.256)));
    let singleBatonD = max(abs(batonTan) - 0.0062, max(0.210 - r, r - 0.256));
    let doubleBatonD = max(abs(abs(wp.x) - 0.0105) - 0.0046, max(0.205 - wp.y, wp.y - 0.257));
    let batonD = mix(singleBatonD, doubleBatonD, isTwelve);
    let batonMask = (1.0 - smoothstep(-0.0014, 0.0014, batonD)) * (1.0 - isSix);
    dialCol *= (1.0 - batonShadow * (1.0 - isSix) * 0.45);
    if (batonMask > 0.001) {
      let facetSplit = mix(smoothstep(-0.0008, 0.0008, batonTan), smoothstep(-0.0008, 0.0008, wp.x), isTwelve);
      let batonCol = mix(metalDark * 2.2 + metalBase * 0.45, metalSpec * 1.08, facetSplit);
      let lumeBar = (1.0 - smoothstep(0.0022, 0.0032, abs(batonTan))) * smoothstep(0.216, 0.222, r) * (1.0 - smoothstep(0.246, 0.252, r));
      let finalBaton = mix(batonCol, vec3f(1.32, 1.18, 0.86), lumeBar * select(0.0, 0.78, refIdx == 2));
      dialCol = mix(dialCol, finalBaton, batonMask);
    }

    // Minimalist applied maison diamond emblem at 12 o'clock.
    let logoP = wp - vec2f(0.0, 0.142);
    let logoDiamond = abs(logoP.x) * 1.15 + abs(logoP.y) * 0.95 - 0.014;
    let logoInner = abs(logoP.x) * 1.15 + abs(logoP.y) * 0.95 - 0.007;
    let logoMask = (1.0 - smoothstep(-0.0012, 0.0012, logoDiamond)) * smoothstep(-0.0012, 0.0012, logoInner);
    let barMask = 1.0 - smoothstep(-0.001, 0.001, max(abs(wp.x) - 0.044, abs(wp.y - 0.114) - 0.0016));
    dialCol = mix(dialCol, metalSpec * 0.96, max(logoMask, barMask * 0.65));

    // 9. 6 o'clock Open-Heart Oscillating Balance Wheel & Ruby Escapement.
    let bp = wp - vec2f(0.0, -0.146);
    let br = length(bp);
    let ba = atan2(bp.y, bp.x);

    let ringBevel = 1.0 - smoothstep(0.0055, 0.0075, abs(br - 0.082));
    let ringLit = 0.28 + 0.72 * smoothstep(-0.5, 0.8, dot(bp / max(br, 1e-4), lightDir));
    dialCol = mix(dialCol, mix(metalDark, metalSpec, ringLit), ringBevel);

    let openMask = 1.0 - smoothstep(0.077, 0.080, br);
    if (openMask > 0.001) {
      let perlage = 0.5 + 0.5 * sin(bp.x * 160.0) * cos(bp.y * 160.0);
      var mechCol = vec3f(0.018, 0.022, 0.028) * (0.72 + 0.28 * perlage);
      mechCol *= (1.0 - smoothstep(0.055, 0.079, br) * 0.68);

      let osc = sin(time * 6.8) * 0.72;
      let baOsc = ba - osc;
      let springR = smoothstep(0.018, 0.022, br) * (1.0 - smoothstep(0.044, 0.049, br));
      let coils = pow(0.5 + 0.5 * sin(br * 560.0 - baOsc), 3.0);
      mechCol += vec3f(0.22, 0.50, 1.05) * springR * coils * 0.58;

      let balGold = vec3f(1.22, 0.86, 0.36);
      let balDark = vec3f(0.24, 0.14, 0.04);
      let rimWheel = 1.0 - smoothstep(0.0055, 0.0072, abs(br - 0.060));
      let screws = 0.72 + 0.28 * smoothstep(0.2, 0.9, cos(baOsc * 12.0));
      let step3 = TAU / 3.0;
      let dSpoke = abs(baOsc - round(baOsc / step3) * step3) * br;
      let spokeMask = (1.0 - smoothstep(0.0024, 0.0038, dSpoke)) * (1.0 - smoothstep(0.058, 0.061, br));
      let wheelMask = max(rimWheel, spokeMask);
      let wheelLit = 0.38 + 0.62 * pow(abs(cos(ba - lightAng)), 2.0);
      mechCol = mix(mechCol, mix(balDark, balGold * 1.25, wheelLit) * screws, wheelMask);

      let bridgeH = 0.010 + 0.011 * exp(-pow(bp.x / 0.024, 2.0));
      let bridgeD = max(abs(bp.y) - bridgeH, abs(bp.x) - 0.078);
      let bridgeMask = 1.0 - smoothstep(-0.0014, 0.0014, bridgeD);
      let bridgeShadow = 1.0 - smoothstep(-0.002, 0.006, max(abs(bp.y + 0.006) - bridgeH, abs(bp.x - 0.004) - 0.078));
      mechCol *= (1.0 - bridgeShadow * 0.52);
      if (bridgeMask > 0.001) {
        let brEdge = 1.0 - smoothstep(0.0, 0.004, abs(abs(bp.y) - bridgeH));
        let brCol = mix(metalDark * 1.4, metalBase * 1.15, 0.45 + 0.38 * sin(bp.x * 160.0)) + metalSpec * brEdge * 0.72;
        mechCol = mix(mechCol, brCol, bridgeMask);
      }

      let rubyMask = 1.0 - smoothstep(0.0095, 0.0115, br);
      if (rubyMask > 0.001) {
        let rGlint = exp(-length(bp - vec2f(-0.003, 0.0035)) * 280.0);
        let rubyCol = mix(vec3f(0.45, 0.015, 0.08), vec3f(1.38, 0.14, 0.34), clamp(1.0 - br / 0.012, 0.0, 1.0)) + vec3f(1.85) * rGlint;
        mechCol = mix(mechCol, rubyCol, rubyMask);
      }

      dialCol = mix(dialCol, mechCol, openMask);
    }

    // 10. Faceted Dauphine Hour & Minute Hands + Sweeping Central Seconds Hand (with real drop shadows!).
    let hourAng = 2.54 - time * 0.0035;
    let minAng = 0.58 - time * 0.022;
    let secAng = 1.24 - time * 0.52;

    let hc = cos(hourAng);
    let hs = sin(hourAng);
    let hpSh = wp - vec2f(0.010, -0.012);
    let hlSh = hpSh.x * hc + hpSh.y * hs;
    let hwSh = -hpSh.x * hs + hpSh.y * hc;
    let hHalfSh = mix(0.0135, 0.0012, clamp(hlSh / 0.158, 0.0, 1.0));
    let hShMask = 1.0 - smoothstep(-0.002, 0.005, max(abs(hwSh) - hHalfSh, max(-0.026 - hlSh, hlSh - 0.158)));
    dialCol *= (1.0 - hShMask * 0.48);

    let hl = wp.x * hc + wp.y * hs;
    let hw = -wp.x * hs + wp.y * hc;
    let hHalf = mix(0.0135, 0.0010, clamp(hl / 0.158, 0.0, 1.0));
    let hMask = 1.0 - smoothstep(-0.0014, 0.0014, max(abs(hw) - hHalf, max(-0.026 - hl, hl - 0.158)));
    if (hMask > 0.001) {
      let hFacet = smoothstep(-0.0008, 0.0008, hw);
      dialCol = mix(dialCol, mix(handShade, handBright, hFacet), hMask);
    }

    let mc = cos(minAng);
    let ms = sin(minAng);
    let mpSh = wp - vec2f(0.012, -0.015);
    let mlSh = mpSh.x * mc + mpSh.y * ms;
    let mwSh = -mpSh.x * ms + mpSh.y * mc;
    let mHalfSh = mix(0.0108, 0.0009, clamp(mlSh / 0.236, 0.0, 1.0));
    let mShMask = 1.0 - smoothstep(-0.002, 0.005, max(abs(mwSh) - mHalfSh, max(-0.032 - mlSh, mlSh - 0.236)));
    dialCol *= (1.0 - mShMask * 0.50);

    let ml = wp.x * mc + wp.y * ms;
    let mw = -wp.x * ms + wp.y * mc;
    let mHalf = mix(0.0108, 0.0008, clamp(ml / 0.236, 0.0, 1.0));
    let mMask = 1.0 - smoothstep(-0.0013, 0.0013, max(abs(mw) - mHalf, max(-0.032 - ml, ml - 0.236)));
    if (mMask > 0.001) {
      let mFacet = smoothstep(-0.0007, 0.0007, mw);
      dialCol = mix(dialCol, mix(handShade, handBright, mFacet), mMask);
    }

    let sc = cos(secAng);
    let ss = sin(secAng);
    let spSh = wp - vec2f(0.015, -0.018);
    let slSh = spSh.x * sc + spSh.y * ss;
    let swSh = -spSh.x * ss + spSh.y * sc;
    let sShaftSh = max(abs(swSh) - 0.0024, max(-0.072 - slSh, slSh - 0.266));
    let sRingSh = abs(length(vec2f(slSh + 0.056, swSh)) - 0.011) - 0.0028;
    let sShMask = 1.0 - smoothstep(-0.0018, 0.0045, min(sShaftSh, sRingSh));
    dialCol *= (1.0 - sShMask * 0.45);

    let sl = wp.x * sc + wp.y * ss;
    let sw = -wp.x * ss + wp.y * sc;
    let sHalf = mix(0.0026, 0.0011, clamp((sl + 0.04) / 0.30, 0.0, 1.0));
    let sShaft = max(abs(sw) - sHalf, max(-0.072 - sl, sl - 0.266));
    let sRing = abs(length(vec2f(sl + 0.056, sw)) - 0.011) - 0.0026;
    let sMask = 1.0 - smoothstep(-0.0011, 0.0011, min(sShaft, sRing));
    if (sMask > 0.001) {
      let sSpec = 0.72 + 0.55 * smoothstep(-0.002, 0.002, sw);
      dialCol = mix(dialCol, secCol * sSpec, sMask);
    }

    let capMask = 1.0 - smoothstep(0.014, 0.0165, r);
    if (capMask > 0.001) {
      let capLit = 0.35 + 0.65 * smoothstep(-0.015, 0.015, dot(wp, lightDir));
      let pinHole = 1.0 - smoothstep(0.0045, 0.006, r);
      dialCol = mix(dialCol, mix(metalDark, metalSpec, capLit) * (1.0 - pinHole * 0.50), capMask);
    }

    // 11. Domed Anti-Reflective Sapphire Crystal Glare.
    let sweepPos = sin(time * 0.42) * 0.14;
    let glareCoord = wp.x * 0.62 - wp.y * 0.78 - 0.08 - sweepPos;
    let softbox = exp(-pow(glareCoord / 0.075, 2.0)) * (1.0 - smoothstep(0.10, 0.292, r)) * 0.10;
    let arEdge = smoothstep(0.225, 0.291, r) * (0.32 + 0.68 * max(keyDot, 0.0));
    dialCol += vec3f(0.96, 0.98, 1.0) * softbox + arTint * arEdge * 0.15;

    color = mix(color, dialCol, dialMask);
  }

  // Fine medium-format commercial studio film grain.
  let grain = fract(sin(dot(uv * viewport, vec2f(12.9898, 78.233)) + fract(time) * 19.0) * 43758.5453) - 0.5;
  color += vec3f(grain * 0.009);

  // ACES Filmic tone mapping -> linear light output.
  let a = 2.51;
  let b = 0.03;
  let c = 2.43;
  let d = 0.59;
  let e2 = 0.14;
  let mapped = clamp((color * (a * color + b)) / (color * (c * color + d) + e2), vec3f(0.0), vec3f(1.0));
  return vec4f(mapped, 1.0);
