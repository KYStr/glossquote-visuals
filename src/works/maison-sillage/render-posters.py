"""Bake O(1) optical perfume flacon, travertine caustics & mist stills for V021 maison-sillage."""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[3]
media = root / "public/media/maison-sillage"
media.mkdir(parents=True, exist_ok=True)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / np.maximum(e1 - e0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def render_still(width, height, ed_idx=0, t_sec=1.9):
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    uv_x = (x + 0.5) / width
    uv_y = (y + 0.5) / height
    aspect = np.float32(width / height)
    scale_min = min(float(aspect), 1.0)

    wpx = (uv_x - 0.5) * (aspect / scale_min)
    wpy = -(uv_y - 0.5) * (1.0 / scale_min)

    if ed_idx == 0:
        wall_sh = np.array([0.24, 0.19, 0.15], dtype=np.float32)
        wall_sun = np.array([0.96, 0.82, 0.64], dtype=np.float32)
        stone_sh = np.array([0.17, 0.135, 0.105], dtype=np.float32)
        stone_sun = np.array([0.76, 0.64, 0.50], dtype=np.float32)
        liq_deep = np.array([0.36, 0.11, 0.010], dtype=np.float32)
        liq_glow = np.array([1.32, 0.66, 0.11], dtype=np.float32)
        caustic_c = np.array([2.10, 1.16, 0.28], dtype=np.float32)
        mist_c = np.array([1.24, 1.10, 0.88], dtype=np.float32)
        m_dark = np.array([0.09, 0.06, 0.025], dtype=np.float32)
        m_mid = np.array([0.68, 0.46, 0.20], dtype=np.float32)
        m_hi = np.array([1.75, 1.44, 0.92], dtype=np.float32)
        cap_base = np.array([0.032, 0.024, 0.020], dtype=np.float32)
        accent_ink = np.array([0.54, 0.24, 0.06], dtype=np.float32)
    elif ed_idx == 1:
        wall_sh = np.array([0.22, 0.145, 0.135], dtype=np.float32)
        wall_sun = np.array([0.92, 0.64, 0.50], dtype=np.float32)
        stone_sh = np.array([0.15, 0.10, 0.095], dtype=np.float32)
        stone_sun = np.array([0.68, 0.46, 0.37], dtype=np.float32)
        liq_deep = np.array([0.22, 0.022, 0.038], dtype=np.float32)
        liq_glow = np.array([1.04, 0.24, 0.18], dtype=np.float32)
        caustic_c = np.array([2.05, 0.58, 0.36], dtype=np.float32)
        mist_c = np.array([1.20, 0.94, 0.82], dtype=np.float32)
        m_dark = np.array([0.08, 0.045, 0.032], dtype=np.float32)
        m_mid = np.array([0.52, 0.28, 0.18], dtype=np.float32)
        m_hi = np.array([1.52, 1.04, 0.74], dtype=np.float32)
        cap_base = np.array([0.024, 0.017, 0.019], dtype=np.float32)
        accent_ink = np.array([0.46, 0.12, 0.11], dtype=np.float32)
    else:
        wall_sh = np.array([0.19, 0.22, 0.205], dtype=np.float32)
        wall_sun = np.array([0.84, 0.89, 0.82], dtype=np.float32)
        stone_sh = np.array([0.135, 0.155, 0.145], dtype=np.float32)
        stone_sun = np.array([0.64, 0.68, 0.62], dtype=np.float32)
        liq_deep = np.array([0.075, 0.20, 0.11], dtype=np.float32)
        liq_glow = np.array([0.62, 0.94, 0.58], dtype=np.float32)
        caustic_c = np.array([1.05, 1.62, 0.96], dtype=np.float32)
        mist_c = np.array([1.08, 1.18, 1.08], dtype=np.float32)
        m_dark = np.array([0.08, 0.09, 0.095], dtype=np.float32)
        m_mid = np.array([0.46, 0.50, 0.52], dtype=np.float32)
        m_hi = np.array([1.58, 1.66, 1.72], dtype=np.float32)
        cap_base = np.array([0.030, 0.042, 0.038], dtype=np.float32)
        accent_ink = np.array([0.12, 0.28, 0.19], dtype=np.float32)

    sun_shift = np.float32(np.sin(t_sec * 0.35) * 0.04)
    diag_u = wpx * 0.64 + wpy * 0.77 - sun_shift
    wbeam = smoothstep(-0.42, -0.14, diag_u) * (1.0 - smoothstep(0.16, 0.44, diag_u))
    mullion = 1.0 - np.exp(-(((diag_u + 0.08) / 0.045) ** 2)) * 0.34
    sun_f = np.clip(wbeam * mullion, 0.0, 1.0)

    # 1. Venetian plaster wall
    plaster = 0.96 + 0.04 * np.sin(wpx * 14.0 + np.sin(wpy * 11.0) * 1.4) * np.cos(wpy * 17.0)
    whg = smoothstep(-0.22, 0.48, wpy)
    wt = (0.12 + 0.88 * sun_f)[..., None]
    col = (wall_sh * (1.0 - wt) + wall_sun * wt) * (plaster * (0.90 + 0.10 * whg))[..., None]
    bg_vig = (1.0 - smoothstep(0.45, 1.12, np.sqrt((wpx * 0.80) ** 2 + (wpy * 1.05) ** 2)) * 0.32)[..., None]
    col *= bg_vig

    # 2. Travertine stone plinth
    ptop = np.float32(-0.212)
    pedge = np.float32(-0.372)
    on_p = (1.0 - smoothstep(ptop - 0.002, ptop + 0.002, wpy))[..., None]
    depth_t = np.clip((ptop - wpy) / (ptop - pedge), 0.0, 1.0)
    pz = 1.0 / np.maximum(ptop - wpy + 0.055, 0.01)
    strata = 0.93 + 0.07 * np.sin(pz * 5.2 + 0.7 * np.sin(wpx * 4.5)) * (0.75 + 0.25 * np.cos(pz * 13.5 - wpx * 3.0))
    fsand = 0.97 + 0.03 * np.sin(wpx * 110.0 + pz * 24.0)
    st_t = (0.18 + 0.82 * sun_f)[..., None]
    deck_c = (stone_sh * (1.0 - st_t) + stone_sun * st_t) * (strata * fsand * (0.85 + 0.15 * depth_t))[..., None]
    crease = (0.68 + 0.32 * smoothstep(0.0, 0.036, ptop - wpy))[..., None]
    stone_c = deck_c * crease

    apron_m = 1.0 - smoothstep(pedge - 0.002, pedge + 0.002, wpy)
    ap_strata = 0.92 + 0.08 * np.sin(wpy * 140.0 + np.sin(wpx * 5.0) * 1.1)
    apron_c = stone_sh * ((0.58 + 0.22 * sun_f) * ap_strata)[..., None]
    stone_c = stone_c * (1.0 - apron_m[..., None]) + apron_c * apron_m[..., None]
    edge_catch = np.exp(-(((wpy - pedge) * 280.0) ** 2)) * (0.28 + 0.72 * sun_f)
    stone_c += wall_sun * (edge_catch * 0.36)[..., None]

    # Grounded shadows
    b_sh = np.exp(-(((wpx - 0.155) / 0.27) ** 2 + ((wpy + 0.285) / 0.056) ** 2) * 1.45) * (1.0 - apron_m) * smoothstep(-0.18, 0.04, wpx) * 0.56
    b_ao = np.exp(-(((wpx + 0.065) / 0.162) ** 2 + ((wpy + 0.268) / 0.017) ** 2) * 2.6) * (1.0 - apron_m) * 0.80
    c_sh = np.exp(-(((wpx + 0.285) / 0.105) ** 2 + ((wpy + 0.282) / 0.025) ** 2) * 1.75) * (1.0 - apron_m) * 0.58
    c_ao = np.exp(-(((wpx + 0.375) / 0.060) ** 2 + ((wpy + 0.282) / 0.013) ** 2) * 3.2) * (1.0 - apron_m) * 0.84
    stone_c *= (1.0 - np.clip(b_sh + b_ao + c_sh + c_ao, 0.0, 0.88))[..., None]

    # Razor-crisp focused refracted glass caustics inside cast shadow
    cax = (wpx - 0.255 - sun_shift * 0.50) / 0.185
    cay = (wpy + 0.290) / 0.046
    ca_env = np.exp(-(cax * cax * 1.25 + cay * cay * 1.45)) * (1.0 - apron_m) * smoothstep(0.065, 0.12, wpx)
    uc = wpx * 28.0 - t_sec * 0.45
    vc = wpy * 68.0 + t_sec * 0.28
    arc1 = np.exp(-(((cay - 0.24 * np.sin(cax * 3.6 - t_sec * 0.95)) * 4.2) ** 2))
    arc2 = np.exp(-(((cay + 0.22 * np.cos(cax * 4.4 + t_sec * 0.78) + 0.18) * 5.0) ** 2))
    rip = np.power(np.clip(0.5 + 0.5 * np.sin(uc + 1.5 * np.sin(vc * 0.55 - t_sec * 1.1)), 0.0, 1.0), 4.0)
    rbeam = np.exp(-(((np.abs(cay) - 0.48) * 6.5) ** 2)) * 0.55
    stone_c += caustic_c * (ca_env * (0.20 + 0.78 * arc1 + 0.58 * arc2 + 0.48 * rip + rbeam))[..., None]
    col = col * (1.0 - on_p) + stone_c * on_p

    # 3. Resting cylindrical magnetic cap
    cpx, cpy = wpx + 0.375, wpy + 0.232
    cap_w, cap_h = np.float32(0.054), np.float32(0.052)
    cqx = np.maximum(np.abs(cpx) - (cap_w - 0.006), 0.0)
    cqy = np.maximum(np.abs(cpy) - (cap_h - 0.006), 0.0)
    cap_m = (1.0 - smoothstep(-0.0018, 0.0018, np.sqrt(cqx * cqx + cqy * cqy) - 0.006))[..., None]
    cxn = np.clip(cpx / cap_w, -1.0, 1.0)
    cyln = np.sqrt(np.maximum(1.0 - cxn * cxn, 0.04))
    slight = smoothstep(-0.9, 0.65, -cxn + 0.25) * 0.65 + np.power(np.maximum(1.0 - np.abs(cxn + 0.36) * 3.4, 0.0), 2.8) * 0.95
    rright = np.power(np.maximum(cxn, 0.0), 4.5) * 0.42
    cap_c = cap_base * (0.35 + 1.45 * cyln * (0.28 + 0.72 * slight))[..., None] + wall_sun * (slight * 0.08 + rright * 0.14)[..., None]
    top_e = (1.0 - smoothstep(0.0, 0.007, np.abs(cpy - cap_h)))[..., None]
    base_r = ((1.0 - smoothstep(0.001, 0.0085, np.abs(cpy + cap_h - 0.005))) * 0.88)[..., None]
    mt_c = (0.30 + 0.70 * slight)[..., None]
    cap_c = cap_c + wall_sun * top_e * 0.28
    cap_c = cap_c * (1.0 - base_r) + (m_dark * (1.0 - mt_c) + m_hi * mt_c) * base_r
    col = col * (1.0 - cap_m) + cap_c * cap_m

    # 4. Glass neck & brushed atomizer
    bx = np.float32(-0.065)
    npx, npy = wpx - bx, wpy - 0.174
    nqx, nqy = np.maximum(np.abs(npx) - 0.046, 0.0), np.maximum(np.abs(npy) - 0.015, 0.0)
    neck_m = ((1.0 - smoothstep(-0.0016, 0.0016, np.sqrt(nqx * nqx + nqy * nqy) - 0.005)) * 0.90)[..., None]
    nx = np.clip(npx / 0.051, -1.0, 1.0)
    nt = np.clip(np.power(np.abs(nx), 2.2) * 0.78 + np.exp(-(((nx + 0.45) * 5.0) ** 2)) * 0.72, 0.0, 1.0)[..., None]
    neck_c = (col * 0.82 + wall_sun * 0.18) * (1.0 - nt) + np.array([1.42, 1.38, 1.28], dtype=np.float32) * nt
    col = col * (1.0 - neck_m) + neck_c * neck_m

    apx, apy = wpx - bx, wpy - 0.224
    aw, ah = np.float32(0.036), np.float32(0.040)
    aqx, aqy = np.maximum(np.abs(apx) - (aw - 0.004), 0.0), np.maximum(np.abs(apy) - (ah - 0.004), 0.0)
    atom_m = (1.0 - smoothstep(-0.0015, 0.0015, np.sqrt(aqx * aqx + aqy * aqy) - 0.004))[..., None]
    axn = np.clip(apx / aw, -1.0, 1.0)
    spec_b = np.exp(-(((axn + 0.36) * 4.8) ** 2)) + np.exp(-(((axn - 0.58) * 7.5) ** 2)) * 0.52
    fbrush = 0.90 + 0.10 * np.sin(apy * 420.0)
    groove = (1.0 - np.exp(-(((apy + 0.012) * 320.0) ** 2)) * 0.72)[..., None]
    at_m = ((0.24 + 0.76 * np.sqrt(np.maximum(1.0 - axn * axn, 0.04))) * fbrush)[..., None]
    ac = (m_dark * (1.0 - at_m) + m_mid * at_m) * groove + m_hi * (spec_b * 0.82)[..., None]
    ac += m_hi * ((1.0 - smoothstep(0.0, 0.006, np.abs(apy - ah))) * 0.52)[..., None]
    noz_r = np.sqrt((wpx - (bx + 0.025)) ** 2 + (wpy - 0.238) ** 2)
    nring = ((1.0 - smoothstep(0.007, 0.009, noz_r)) * 0.70)[..., None]
    nhole = (1.0 - smoothstep(0.0032, 0.0048, noz_r))[..., None]
    ac = ac * (1.0 - nring) + (m_hi * 0.9) * nring
    ac = ac * (1.0 - nhole) + np.array([0.015, 0.015, 0.018], dtype=np.float32) * nhole
    col = col * (1.0 - atom_m) + ac * atom_m

    # 5. Heavy-bottom glass perfume flacon
    bpx, bpy = wpx - bx, wpy + 0.052
    fw, fh = np.float32(0.154), np.float32(0.214)
    fqx, fqy = np.maximum(np.abs(bpx) - (fw - 0.020), 0.0), np.maximum(np.abs(bpy) - (fh - 0.020), 0.0)
    flacon_d = np.sqrt(fqx * fqx + fqy * fqy) - 0.020
    flacon_m = (1.0 - smoothstep(-0.0018, 0.0018, flacon_d))[..., None]

    iw, ih = np.float32(0.126), np.float32(0.166)
    iqx, iqy = np.maximum(np.abs(bpx) - (iw - 0.012), 0.0), np.maximum(np.abs(bpy - 0.022) - (ih - 0.012), 0.0)
    in_cav = 1.0 - smoothstep(-0.002, 0.002, np.sqrt(iqx * iqx + iqy * iqy) - 0.012)

    glass_c = col * np.array([0.88, 0.90, 0.89], dtype=np.float32) + wall_sun * 0.14
    wave = 0.0048 * np.sin(bpx * 24.0 + t_sec * 1.85) + 0.0020 * np.cos(bpx * 42.0 - t_sec * 2.35)
    liq_top = 0.126 + wave
    in_liq = (in_cav * (1.0 - smoothstep(liq_top - 0.003, liq_top + 0.003, bpy)))[..., None]

    tube_m = ((1.0 - smoothstep(0.0026, 0.0046, np.abs(bpx - 0.002 * np.sin(bpy * 8.0))))
              * smoothstep(-0.145, -0.138, bpy) * (1.0 - smoothstep(0.188, 0.195, bpy)))[..., None]
    glass_c = glass_c * (1.0 - tube_m * 0.28) + (wall_sun * 0.92) * (tube_m * 0.28)

    eth = np.power(np.clip(np.abs(bpx) / iw, 0.0, 1.0), 2.0)
    vg = smoothstep(-0.155, liq_top, bpy)
    sth = np.exp(-(((bpx + 0.032 - sun_shift * 0.4) / 0.088) ** 2))
    lt = np.clip(0.20 + 0.65 * sth + 0.22 * vg, 0.0, 1.25)[..., None]
    lc = (liq_deep * (1.0 - lt) + liq_glow * lt) * (1.0 - eth * 0.56)[..., None]
    mrim = np.exp(-(((bpy - liq_top) * 230.0) ** 2))[..., None]
    lc += (liq_glow * 1.15 + 0.72) * mrim * 0.95
    lc = lc * (1.0 - tube_m * 0.34) + (lc * 1.24 + 0.12) * (tube_m * 0.34)
    glass_c = glass_c * (1.0 - in_liq * 0.96) + lc * (in_liq * 0.96)

    in_base = ((1.0 - smoothstep(-0.148, -0.136, bpy)) * 0.94)[..., None]
    bglow = (np.exp(-(((bpy + 0.166) * 56.0) ** 2)) * (0.52 + 0.48 * np.cos(bpx * 16.0)))[..., None]
    bdark = (np.exp(-(((bpy + 0.196) * 105.0) ** 2)) * 0.72)[..., None]
    brim = (np.exp(-(((bpy + 0.208) * 220.0) ** 2)) * 0.85)[..., None]
    bbody = (stone_sh * 0.65 + liq_deep * 0.45) * 0.52 + (caustic_c * 0.55 + stone_sun * 0.45) * 0.48
    glass_c = glass_c * (1.0 - in_base) + (bbody * (1.0 - bdark) + caustic_c * bglow * 0.62 + wall_sun * brim) * in_base

    lbev = np.exp(-(((bpx + 0.136) / 0.010) ** 2)) * (1.0 - smoothstep(0.185, 0.210, np.abs(bpy)))
    linn = np.exp(-(((bpx + 0.114) / 0.006) ** 2)) * (1.0 - smoothstep(0.175, 0.205, np.abs(bpy)))
    rbev = np.exp(-(((bpx - 0.136) / 0.009) ** 2)) * (1.0 - smoothstep(0.185, 0.210, np.abs(bpy)))
    shsp = np.exp(-(((bpy - 0.198) / 0.007) ** 2)) * (1.0 - smoothstep(0.11, 0.145, np.abs(bpx)))
    gedge = smoothstep(-0.014, -0.001, flacon_d)[..., None]
    glass_c *= (1.0 - gedge * 0.64)
    prefl = np.exp(-(((bpx * 0.82 - bpy * 0.56 + 0.05 - sun_shift * 0.6) / 0.038) ** 2)) * 0.20
    glass_c += np.array([1.38, 1.34, 1.26], dtype=np.float32) * (lbev * 0.86 + rbev * 0.58 + shsp * 0.72 + prefl)[..., None]
    glass_c += caustic_c * (linn * 0.45)[..., None]

    # 6. Cotton apothecary label
    lpx, lpy = bpx, bpy - 0.004
    lw, lh = np.float32(0.094), np.float32(0.088)
    lsh = 1.0 - smoothstep(-0.002, 0.009, np.maximum(np.abs(lpx - 0.006) - lw, np.abs(lpy + 0.007) - lh))
    glass_c *= (1.0 - lsh * 0.36)[..., None]
    lm = (1.0 - smoothstep(-0.0014, 0.0014, np.maximum(np.abs(lpx) - lw, np.abs(lpy) - lh)))[..., None]
    pgrain = 0.96 + 0.04 * np.sin(lpx * 320.0) * np.cos(lpy * 280.0)
    plight = 0.86 + 0.16 * smoothstep(-lw, lw, -lpx + 0.02)
    lab_c = np.array([0.95, 0.91, 0.84], dtype=np.float32) * (pgrain * plight)[..., None]
    bd = np.abs(np.maximum(np.abs(lpx) - (lw - 0.011), np.abs(lpy) - (lh - 0.011)))
    bm = ((1.0 - smoothstep(0.0008, 0.0020, bd)) * 0.80)[..., None]
    lab_c = lab_c * (1.0 - bm) + (accent_ink * 0.70) * bm
    sdot = (1.0 - smoothstep(0.0065, 0.0082, np.sqrt(lpx * lpx + (lpy - 0.044) ** 2)))[..., None]
    b1 = 1.0 - smoothstep(-0.0008, 0.0008, np.maximum(np.abs(lpx) - 0.056, np.abs(lpy - 0.014) - 0.0036))
    b2 = 1.0 - smoothstep(-0.0008, 0.0008, np.maximum(np.abs(lpx) - 0.038, np.abs(lpy + 0.004) - 0.0020))
    b3 = 1.0 - smoothstep(-0.0008, 0.0008, np.maximum(np.abs(lpx) - 0.064, np.abs(lpy + 0.026) - 0.0010))
    b4 = 1.0 - smoothstep(-0.0008, 0.0008, np.maximum(np.abs(lpx) - 0.030, np.abs(lpy + 0.048) - 0.0018))
    inkm = np.maximum(np.maximum(b1, b2 * 0.72), np.maximum(b3 * 0.45, b4 * 0.60))[..., None]
    lab_c = lab_c * (1.0 - inkm) + np.array([0.075, 0.062, 0.054], dtype=np.float32) * inkm
    lab_c = lab_c * (1.0 - sdot) + accent_ink * sdot
    glass_c = glass_c * (1.0 - lm) + lab_c * lm

    col = col * (1.0 - flacon_m) + glass_c * flacon_m

    # 7. Silky sunlit atomized fragrance mist plume (zero dashed lines!)
    sp_cyc = ((t_sec + 1.0) / 6.0) % 1.0
    sp_life = float(smoothstep(0.0, 0.22, sp_cyc) * (1.0 - smoothstep(0.76, 1.0, sp_cyc)))
    mpx, mpy = wpx - (bx + 0.030), wpy - 0.238
    salong = mpx * 0.92 + mpy * 0.39
    scross = -mpx * 0.39 + mpy * 0.92
    reach = float(0.08 + 0.48 * smoothstep(0.0, 0.74, sp_cyc))
    cwidth = 0.010 + np.maximum(salong, 0.0) * 0.38
    cenv = smoothstep(-0.004, 0.028, salong) * (1.0 - smoothstep(reach * 0.45, reach, salong)) * np.exp(-((scross / np.maximum(cwidth, 0.01)) ** 2) * 1.45)
    jcore = smoothstep(-0.002, 0.014, salong) * (1.0 - smoothstep(0.04, 0.16, salong)) * np.exp(-((scross / (0.006 + np.maximum(salong, 0.0) * 0.16)) ** 2) * 1.8) * 0.85

    mux = salong * 6.5 - t_sec * 0.92
    muy = scross * 7.8 - np.sin(salong * 5.2 - t_sec * 0.55) * 0.65
    v1 = np.sin(mux * 1.9 + 1.3 * np.cos(muy * 2.3 + t_sec * 0.45)) * np.cos(muy * 2.1 - mux * 1.1)
    v2 = np.sin(mux * 4.3 - muy * 3.7 + 0.9 * np.sin(muy * 3.1 - t_sec * 0.6)) * 0.48
    v3 = np.cos(mux * 7.1 + muy * 6.4 - t_sec * 0.8) * 0.24
    mtex = smoothstep(-0.22, 1.12, v1 + v2 + v3 + 0.52)
    mdens = np.clip((cenv * mtex * 0.72 + jcore * 0.58) * sp_life, 0.0, 0.76)[..., None]

    sp1x, sp1y = wpx * 26.0 - t_sec * 0.72, wpy * 26.0 - t_sec * 0.31
    sp2x, sp2y = wpx * 39.0 - t_sec * 0.95, wpy * 39.0 - t_sec * 0.42
    mote_a = np.power(np.maximum(np.sin(sp1x) * np.sin(sp1y), 0.0), 14.0)
    mote_b = np.power(np.maximum(np.cos(sp2x + sp2y * 0.5) * np.cos(sp2y - sp2x * 0.5), 0.0), 16.0)
    motes = ((mote_a * 0.7 + mote_b * 0.9) * cenv * sp_life * 0.85)[..., None]

    st_m = (0.28 + 0.42 * sun_f)[..., None]
    lit_m = mist_c * (1.0 - st_m) + (caustic_c * 0.55 + 0.82) * st_m
    col = col * (1.0 - mdens) + lit_m * mdens + (wall_sun * 1.5 + caustic_c * 0.45) * motes

    rng = np.random.default_rng(210 + ed_idx)
    col += rng.uniform(-0.004, 0.004, size=col.shape).astype(np.float32)

    a, b, c, d, e2 = 2.51, 0.03, 2.43, 0.59, 0.14
    mapped = np.clip((col * (a * col + b)) / (col * (c * col + d) + e2), 0.0, 1.0)
    srgb = np.where(mapped <= 0.0031308, mapped * 12.92, 1.055 * np.power(np.maximum(mapped, 1e-6), 1.0 / 2.4) - 0.055)
    return Image.fromarray((np.clip(srgb, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8), mode="RGB")


if __name__ == "__main__":
    for idx, name in enumerate(("neroli", "figue", "cedre")):
        render_still(1440, 900, ed_idx=idx, t_sec=1.9 + idx * 0.4).save(media / f"{name}.webp", quality=91, method=6)
    render_still(1200, 800, ed_idx=0, t_sec=1.9).save(media / "cover.webp", quality=91, method=6)
    render_still(128, 128, ed_idx=0, t_sec=1.9).resize((64, 64), Image.Resampling.LANCZOS).save(media / "icon.png")
    print("Re-baked upgraded maison-sillage haute parfumerie stills and icon.")
