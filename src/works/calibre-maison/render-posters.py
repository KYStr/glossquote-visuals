"""Bake O(1) Haute Horlogerie macro timepiece stills for V020 calibre-maison."""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[3]
media = root / "public/media/calibre-maison"
media.mkdir(parents=True, exist_ok=True)

TAU = np.float32(2.0 * np.pi)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / np.maximum(e1 - e0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def render_still(width, height, ref_idx=0, t_sec=1.6):
    y, x = np.mgrid[0:height, 0:width].astype(np.float32)
    uv_x = (x + 0.5) / width
    uv_y = (y + 0.5) / height
    aspect = np.float32(width / height)
    scale_min = min(float(aspect), 1.0)

    wpx = (uv_x - 0.5) * (aspect / scale_min)
    wpy = -(uv_y - 0.5) * (1.0 / scale_min)
    r = np.sqrt(wpx * wpx + wpy * wpy)
    ang = np.arctan2(wpy, wpx)

    light_ang = np.float32(2.18 + np.sin(t_sec * 0.42) * 0.36)
    ldx, ldy = np.float32(np.cos(light_ang)), np.float32(np.sin(light_ang))

    if ref_idx == 0:
        metal_base = np.array([0.27, 0.30, 0.35], dtype=np.float32)
        metal_spec = np.array([1.62, 1.70, 1.84], dtype=np.float32)
        metal_dark = np.array([0.018, 0.022, 0.030], dtype=np.float32)
        dial_dark = np.array([0.010, 0.032, 0.095], dtype=np.float32)
        dial_mid = np.array([0.038, 0.118, 0.305], dtype=np.float32)
        dial_spec = np.array([0.32, 0.58, 1.05], dtype=np.float32)
        hand_bright = np.array([1.48, 1.54, 1.64], dtype=np.float32)
        hand_shade = np.array([0.075, 0.095, 0.135], dtype=np.float32)
        sec_col = np.array([0.18, 0.52, 1.32], dtype=np.float32)
        bg_dark = np.array([0.005, 0.007, 0.012], dtype=np.float32)
        bg_glow = np.array([0.020, 0.036, 0.072], dtype=np.float32)
        ar_tint = np.array([0.22, 0.48, 0.98], dtype=np.float32)
    elif ref_idx == 1:
        metal_base = np.array([0.46, 0.25, 0.15], dtype=np.float32)
        metal_spec = np.array([1.78, 1.22, 0.84], dtype=np.float32)
        metal_dark = np.array([0.045, 0.018, 0.010], dtype=np.float32)
        dial_dark = np.array([0.22, 0.092, 0.062], dtype=np.float32)
        dial_mid = np.array([0.56, 0.275, 0.195], dtype=np.float32)
        dial_spec = np.array([1.08, 0.68, 0.48], dtype=np.float32)
        hand_bright = np.array([0.16, 0.28, 0.56], dtype=np.float32)
        hand_shade = np.array([0.018, 0.030, 0.072], dtype=np.float32)
        sec_col = np.array([1.18, 0.82, 0.48], dtype=np.float32)
        bg_dark = np.array([0.009, 0.006, 0.005], dtype=np.float32)
        bg_glow = np.array([0.048, 0.024, 0.016], dtype=np.float32)
        ar_tint = np.array([0.95, 0.62, 0.40], dtype=np.float32)
    else:
        metal_base = np.array([0.078, 0.085, 0.098], dtype=np.float32)
        metal_spec = np.array([0.68, 0.72, 0.80], dtype=np.float32)
        metal_dark = np.array([0.008, 0.009, 0.012], dtype=np.float32)
        dial_dark = np.array([0.014, 0.016, 0.022], dtype=np.float32)
        dial_mid = np.array([0.095, 0.105, 0.125], dtype=np.float32)
        dial_spec = np.array([0.46, 0.50, 0.58], dtype=np.float32)
        hand_bright = np.array([1.52, 1.18, 0.68], dtype=np.float32)
        hand_shade = np.array([0.16, 0.11, 0.055], dtype=np.float32)
        sec_col = np.array([1.48, 1.04, 0.46], dtype=np.float32)
        bg_dark = np.array([0.005, 0.006, 0.008], dtype=np.float32)
        bg_glow = np.array([0.032, 0.028, 0.022], dtype=np.float32)
        ar_tint = np.array([0.76, 0.64, 0.44], dtype=np.float32)

    # 1. Velvet studio backdrop
    bg_grad = (
        np.exp(-np.sqrt((wpx + 0.36) ** 2 + (wpy - 0.32) ** 2) * 1.85) * 0.85
        + np.exp(-np.sqrt((wpx - 0.46) ** 2 + (wpy + 0.32) ** 2) * 2.15) * 0.32
    )
    vig = (1.0 - smoothstep(0.32, 0.96, np.sqrt((wpx * 0.85) ** 2 + (wpy * 1.15) ** 2)) * 0.55)[..., None]
    col = (bg_dark + bg_glow * bg_grad[..., None]) * vig

    case_sh = np.exp(-np.maximum(np.sqrt((wpx - 0.024) ** 2 + (wpy + 0.028) ** 2) - 0.355, 0.0) * 14.0) * 0.82
    col *= (1.0 - case_sh)[..., None]

    # 2. Integrated strap / bracelet
    ax, ay = np.abs(wpx), np.abs(wpy)
    strap_w = 0.156 - np.maximum(ay - 0.38, 0.0) * 0.08
    strap_d = np.maximum(ax - strap_w, 0.315 - ay)
    strap_m = (1.0 - smoothstep(-0.0025, 0.0025, strap_d))[..., None]
    cyl = np.sqrt(np.maximum(1.0 - np.power(wpx / np.maximum(strap_w, 0.01), 2.0) * 0.72, 0.04))
    if ref_idx == 0:
        lp = (ay * 12.0) % 1.0
        link_seam = smoothstep(0.0, 0.09, lp) * (1.0 - smoothstep(0.91, 1.0, lp))
        center_link = (1.0 - smoothstep(0.050, 0.054, ax))[..., None]
        side_groove = (1.0 - np.exp(-(((ax - 0.052) * 320.0) ** 2)) * 0.75)[..., None]
        lcurve = 0.45 + 0.55 * np.sin(lp * np.pi)
        br_grain = 0.90 + 0.10 * np.sin(wpx * 260.0)
        st_t = (cyl * lcurve * br_grain)[..., None]
        side_c = metal_dark * (1.0 - st_t) + metal_base * 0.95 * st_t
        cspec = np.power(np.maximum(0.5 + 0.5 * np.sin(ay * 68.0 + light_ang), 0.0), 3.0)
        ct = (cyl * 0.75)[..., None]
        cent_c = metal_dark * 0.9 * (1.0 - ct) + metal_base * 1.15 * ct + metal_spec * (cspec * 0.45)[..., None]
        strap_c = (side_c * (1.0 - center_link) + cent_c * center_link) * (0.20 + 0.80 * link_seam)[..., None] * side_groove
    elif ref_idx == 1:
        scales = 0.78 + 0.22 * np.sin(wpx * 58.0 + np.sin(wpy * 44.0) * 1.4) * np.cos(wpy * 62.0)
        stitch = (1.0 - smoothstep(0.002, 0.0045, np.abs(ax - (strap_w - 0.018)))) * smoothstep(0.25, 0.55, np.sin(wpy * 195.0))
        strap_c = np.array([0.068, 0.036, 0.024], dtype=np.float32) * (cyl * scales)[..., None]
        st_m = (stitch * 0.78)[..., None]
        strap_c = strap_c * (1.0 - st_m) + np.array([0.72, 0.58, 0.44], dtype=np.float32) * st_m
    else:
        rib = smoothstep(0.048, 0.056, ax)
        redge = np.exp(-(((ax - 0.052) * 300.0) ** 2))[..., None]
        micro = 0.92 + 0.08 * np.sin(wpy * 220.0)
        strap_c = np.array([0.022, 0.024, 0.028], dtype=np.float32) * (cyl * (0.72 + 0.28 * rib) * micro)[..., None] + 0.035 * redge
    under_c = (0.28 + 0.72 * smoothstep(0.34, 0.43, ay))[..., None]
    col = col * (1.0 - strap_m) + (strap_c * under_c) * strap_m

    # 3. Tapered architectural lugs
    lug_t = np.clip((ay - 0.28) / 0.195, 0.0, 1.0)
    lug_out = 0.242 * (1.0 - lug_t) + 0.194 * lug_t
    lug_in = 0.154 * (1.0 - lug_t) + 0.156 * lug_t
    lug_d = np.maximum(np.maximum(ax - lug_out, lug_in - ax), np.maximum(ay - 0.468, 0.24 - ay))
    lug_m = (1.0 - smoothstep(-0.0025, 0.0025, lug_d))[..., None]
    rad_x = wpx / np.maximum(r, 1e-4)
    rad_y = wpy / np.maximum(r, 1e-4)
    key_dot = rad_x * ldx + rad_y * ldy
    rim_dot = -key_dot
    bevel_out = 1.0 - smoothstep(0.001, 0.017, np.abs(ax - lug_out))
    bevel_in = 1.0 - smoothstep(0.001, 0.013, np.abs(ax - lug_in))
    tip_fade = 1.0 - smoothstep(0.34, 0.468, ay)
    lug_side = smoothstep(-0.35, 0.55, key_dot)
    brush = 0.88 + 0.12 * np.sin(wpx * 460.0)
    lt = ((0.22 + 0.74 * lug_side) * brush)[..., None]
    lug_c = (metal_dark * (1.0 - lt) + metal_base * lt) * (0.48 + 0.52 * tip_fade)[..., None]
    lug_c += metal_spec * ((bevel_out * (0.28 + 0.72 * lug_side) + bevel_in * 0.42) * 0.92)[..., None]
    col = col * (1.0 - lug_m) + lug_c * lug_m

    # 4. Crown guards & fluted crown
    gx = wpx - 0.355
    g_env = 0.042 * np.exp(-(((ay - 0.068) / 0.032) ** 2))
    g_d = np.maximum(gx - g_env, np.maximum(-gx - 0.03, ay - 0.115))
    g_m = (1.0 - smoothstep(-0.0025, 0.0025, g_d))[..., None]
    g_lit = (0.32 + 0.68 * smoothstep(-0.1, 0.1, wpy * ldy + 0.03))[..., None]
    col = col * (1.0 - g_m) + (metal_dark * (1.0 - g_lit) + metal_base * g_lit + metal_spec * 0.14) * g_m

    cr_px, cr_py = wpx - 0.394, wpy
    q_x = np.maximum(np.abs(cr_px) - 0.026, 0.0)
    q_y = np.maximum(np.abs(cr_py) - 0.048, 0.0)
    cr_round = np.sqrt(q_x * q_x + q_y * q_y) - 0.009
    cr_m = ((1.0 - smoothstep(-0.002, 0.002, cr_round)) * (wpx >= 0.345))[..., None]
    cy_sh = np.sqrt(np.maximum(1.0 - np.power(cr_py / 0.058, 2.0), 0.04))
    flute = 0.5 + 0.5 * np.cos(cr_py * 290.0)
    flute_lit = np.power(flute, 2.0) * (0.35 + 0.65 * smoothstep(-0.06, 0.06, cr_py))
    cap_bev = smoothstep(0.018, 0.034, cr_px)[..., None]
    crt = ((0.24 + 0.68 * cy_sh) * (0.45 + 0.55 * flute))[..., None]
    cr_c = metal_dark * (1.0 - crt) + metal_base * crt + metal_spec * (flute_lit * 0.56)[..., None] * (1.0 - cap_bev * 0.5)
    cr_c = cr_c * (1.0 - cap_bev * 0.65) + (metal_dark * 1.4 + metal_spec * (0.32 * cy_sh)[..., None]) * (cap_bev * 0.65)
    col = col * (1.0 - cr_m) + cr_c * cr_m

    # 5. Multi-stepped bezel
    outer_m = (1.0 - smoothstep(0.367, 0.371, r))[..., None]
    aniso_b = np.power(np.abs(np.cos(ang - light_ang)), 3.6) * 0.90 + np.power(np.abs(np.cos(ang - light_ang + 0.62)), 18.0) * 0.52
    dark_card = (1.0 - 0.45 * np.power(np.abs(np.sin(ang - light_ang)), 3.0))[..., None]
    circ_b = 0.88 + 0.12 * np.sin(r * 980.0 + np.sin(ang * 14.0) * 0.4)
    ob_t = (smoothstep(-0.35, 0.88, key_dot) * 0.85 + np.power(np.maximum(rim_dot, 0.0), 3.2) * 0.52)[..., None]
    ob_c = metal_dark * (1.0 - ob_t) + metal_spec * 0.96 * ob_t
    fb_t = ((0.20 + 0.80 * aniso_b) * circ_b)[..., None]
    fb_c = (metal_dark * (1.0 - fb_t) + metal_base * 1.12 * fb_t) * dark_card + metal_spec * (np.power(np.abs(np.cos(ang - light_ang)), 22.0) * 0.68)[..., None]
    rh_t = (smoothstep(-0.32, 0.78, -key_dot) * 0.82 + np.power(np.maximum(key_dot, 0.0), 5.0) * 0.62)[..., None]
    rh_c = metal_dark * 0.75 * (1.0 - rh_t) + metal_spec * 0.95 * rh_t
    m_flat = (1.0 - smoothstep(0.348, 0.353, r))[..., None]
    m_reh = (1.0 - smoothstep(0.305, 0.310, r))[..., None]
    bez_c = ob_c * (1.0 - m_flat) + fb_c * m_flat
    bez_c = bez_c * (1.0 - m_reh) + rh_c * m_reh
    edge1 = np.exp(-(((r - 0.350) * 290.0) ** 2)) * (0.35 + 0.65 * np.maximum(key_dot, 0.0))
    edge2 = np.exp(-(((r - 0.308) * 320.0) ** 2)) * (0.35 + 0.65 * np.maximum(-key_dot, 0.0))
    bez_c += metal_spec * (edge1 * 0.85 + edge2 * 0.72)[..., None]
    col = col * (1.0 - outer_m) + bez_c * outer_m

    # 6. Dial surface
    dial_m = (1.0 - smoothstep(0.289, 0.293, r))[..., None]
    if ref_idx == 0:
        sr_b = np.power(np.abs(np.cos(ang - light_ang)), 4.6)
        sr_t = np.power(np.abs(np.cos(ang - light_ang)), 26.0)
        rg = 0.87 + 0.13 * np.sin(ang * 260.0 + np.sin(r * 40.0) * 0.3)
        rd = (1.0 - smoothstep(0.05, 0.29, r) * 0.38)[..., None]
        dt = ((0.20 + 0.80 * sr_b) * rg)[..., None]
        dial_c = (dial_dark * (1.0 - dt) + dial_mid * dt) * rd + dial_spec * (sr_t * 0.68 * rg)[..., None]
    elif ref_idx == 1:
        g1 = np.abs(np.sin((wpx + wpy) * 195.0))
        g2 = np.abs(np.sin((wpx - wpy) * 195.0))
        pyr = g1 * g2
        ros = 0.5 + 0.5 * np.sin(r * 180.0 + np.sin(ang * 24.0) * 1.3)
        gm = (1.0 - smoothstep(0.228, 0.236, r))[..., None]
        sheen = np.power(np.abs(np.cos(ang - light_ang)), 3.2) * 0.72 + 0.28
        ct = (0.32 + 0.68 * pyr * (0.65 + 0.35 * ros))[..., None]
        cent_c = (dial_dark * (1.0 - ct) + dial_mid * ct) * (0.72 + 0.42 * sheen)[..., None]
        spkl = (np.power(np.maximum(pyr * sheen, 0.0), 4.0) * 0.62)[..., None]
        tt = (0.40 + 0.50 * np.power(np.abs(np.cos(ang - light_ang)), 3.0))[..., None]
        trk_c = (dial_dark * 1.1 * (1.0 - tt) + dial_mid * 0.90 * tt) * (0.93 + 0.07 * np.sin(r * 900.0))[..., None]
        dial_c = trk_c * (1.0 - gm) + (cent_c + dial_spec * spkl) * gm
        rg_m = (np.exp(-(((r - 0.232) * 320.0) ** 2)) * 0.80)[..., None]
        dial_c = dial_c * (1.0 - rg_m) + (dial_dark * 0.45) * rg_m
    else:
        u1 = wpx * 0.966 + wpy * 0.259
        v1 = -wpx * 0.259 + wpy * 0.966
        u2 = wpx * 0.500 + wpy * 0.866
        v2 = -wpx * 0.866 + wpy * 0.500
        u3 = wpx * 0.500 - wpy * 0.866
        v3 = wpx * 0.866 + wpy * 0.500
        id1 = np.floor(u1 * 26.0 + 0.35 * np.floor(v1 * 9.0))
        id2 = np.floor(u2 * 31.0 - 0.42 * np.floor(v2 * 11.0))
        id3 = np.floor(u3 * 22.0 + 0.28 * np.floor(v3 * 8.0))
        h1 = (np.sin(id1 * 127.1 + 31.7) * 43758.5453) % 1.0
        h2 = (np.sin(id2 * 269.5 + 17.3) * 43758.5453) % 1.0
        h3 = (np.sin(id3 * 419.2 + 53.1) * 43758.5453) % 1.0
        p1 = (h1 >= 0.46).astype(np.float32)
        p2 = (h2 >= 0.50).astype(np.float32) * (1.0 - p1)
        p3 = 1.0 - np.maximum(p1, p2)
        l1 = (0.18 + 0.82 * np.power(np.abs(np.cos(light_ang - 0.26)), 3.0)) * (0.86 + 0.14 * np.sin(v1 * 340.0))
        l2 = (0.18 + 0.82 * np.power(np.abs(np.cos(light_ang - 1.32)), 3.0)) * (0.86 + 0.14 * np.sin(v2 * 380.0))
        l3 = (0.18 + 0.82 * np.power(np.abs(np.cos(light_ang - 2.38)), 3.0)) * (0.86 + 0.14 * np.sin(v3 * 310.0))
        val = np.clip(p1 * l1 * (0.55 + 0.45 * h1) + p2 * l2 * (0.48 + 0.52 * h2) + p3 * l3 * (0.35 + 0.55 * h3), 0.0, 1.0)
        be1 = np.exp(-((np.abs(((u1 * 26.0 + 0.35 * np.floor(v1 * 9.0)) % 1.0) - 0.5) - 0.48) ** 2) * 600.0) * p1
        be2 = np.exp(-((np.abs(((u2 * 31.0 - 0.42 * np.floor(v2 * 11.0)) % 1.0) - 0.5) - 0.48) ** 2) * 600.0) * p2
        vt = val[..., None]
        dial_c = dial_dark * (1.0 - vt) + dial_mid * 1.45 * vt + dial_spec * (np.power(val, 2.8) * 0.52 + (be1 + be2) * 0.16)[..., None]

    dial_c *= (1.0 - smoothstep(0.252, 0.292, r) * 0.58)[..., None]
    dial_c += metal_spec * (np.exp(-(((r - 0.264) * 420.0) ** 2)) * 0.35 * 0.22)[..., None]

    # 7. 60 Minute Ticks
    step60 = TAU / 60.0
    idx60 = np.round(ang / step60)
    da60 = ang - idx60 * step60
    is_five = (np.abs(idx60 - np.round(idx60 / 5.0) * 5.0) <= 0.1).astype(np.float32)
    tw = 0.0014 * (1.0 - is_five) + 0.0025 * is_five
    tin = 0.270 * (1.0 - is_five) + 0.265 * is_five
    td = np.maximum(np.abs(da60) * r - tw, np.maximum(tin - r, r - 0.282))
    tm = ((1.0 - smoothstep(-0.0012, 0.0012, td)) * (0.55 * (1.0 - is_five) + 0.94 * is_five))[..., None]
    tick_col = metal_base * 0.38 + metal_spec * 0.62
    dial_c = dial_c * (1.0 - tm) + tick_col * tm

    # 8. 12 Faceted Baton Hour Indices
    step12 = TAU / 12.0
    idx12 = np.round(ang / step12)
    da12 = ang - idx12 * step12
    is_12 = ((np.abs(wpx) <= 0.045) & (wpy >= 0.16)).astype(np.float32)
    is_6 = ((np.abs(wpx) <= 0.065) & (wpy <= -0.14)).astype(np.float32)
    btan = da12 * r
    bsh = 1.0 - smoothstep(-0.002, 0.004, np.maximum(np.abs(btan - 0.003) - 0.0068, np.maximum(0.208 - (r - 0.003), (r - 0.003) - 0.256)))
    dial_c *= (1.0 - bsh * (1.0 - is_6) * 0.45)[..., None]
    s_bd = np.maximum(np.abs(btan) - 0.0062, np.maximum(0.210 - r, r - 0.256))
    d_bd = np.maximum(np.abs(np.abs(wpx) - 0.0105) - 0.0046, np.maximum(0.205 - wpy, wpy - 0.257))
    bd = s_bd * (1.0 - is_12) + d_bd * is_12
    bm = ((1.0 - smoothstep(-0.0014, 0.0014, bd)) * (1.0 - is_6))[..., None]
    fsplit = (smoothstep(-0.0008, 0.0008, btan) * (1.0 - is_12) + smoothstep(-0.0008, 0.0008, wpx) * is_12)[..., None]
    bcol = (metal_dark * 2.2 + metal_base * 0.45) * (1.0 - fsplit) + (metal_spec * 1.08) * fsplit
    if ref_idx == 2:
        lume = ((1.0 - smoothstep(0.0022, 0.0032, np.abs(btan))) * smoothstep(0.216, 0.222, r) * (1.0 - smoothstep(0.246, 0.252, r)) * 0.78)[..., None]
        bcol = bcol * (1.0 - lume) + np.array([1.32, 1.18, 0.86], dtype=np.float32) * lume
    dial_c = dial_c * (1.0 - bm) + bcol * bm

    # Emblem at 12 o'clock
    lpx, lpy = wpx, wpy - 0.142
    ldia = np.abs(lpx) * 1.15 + np.abs(lpy) * 0.95 - 0.014
    linn = np.abs(lpx) * 1.15 + np.abs(lpy) * 0.95 - 0.007
    lm = (1.0 - smoothstep(-0.0012, 0.0012, ldia)) * smoothstep(-0.0012, 0.0012, linn)
    barm = 1.0 - smoothstep(-0.001, 0.001, np.maximum(np.abs(wpx) - 0.044, np.abs(wpy - 0.114) - 0.0016))
    em = np.maximum(lm, barm * 0.65)[..., None]
    dial_c = dial_c * (1.0 - em) + (metal_spec * 0.96) * em

    # 9. 6 o'clock Open-Heart Balance Wheel & Ruby Escapement
    bpx, bpy = wpx, wpy + 0.146
    br = np.sqrt(bpx * bpx + bpy * bpy)
    ba = np.arctan2(bpy, bpx)
    rbev = (1.0 - smoothstep(0.0055, 0.0075, np.abs(br - 0.082)))[..., None]
    rlit = (0.28 + 0.72 * smoothstep(-0.5, 0.8, (bpx * ldx + bpy * ldy) / np.maximum(br, 1e-4)))[..., None]
    dial_c = dial_c * (1.0 - rbev) + (metal_dark * (1.0 - rlit) + metal_spec * rlit) * rbev

    om = (1.0 - smoothstep(0.077, 0.080, br))[..., None]
    perl = 0.5 + 0.5 * np.sin(bpx * 160.0) * np.cos(bpy * 160.0)
    mech = np.array([0.018, 0.022, 0.028], dtype=np.float32) * ((0.72 + 0.28 * perl) * (1.0 - smoothstep(0.055, 0.079, br) * 0.68))[..., None]
    osc = np.float32(np.sin(t_sec * 6.8) * 0.72)
    ba_o = ba - osc
    sp_r = smoothstep(0.018, 0.022, br) * (1.0 - smoothstep(0.044, 0.049, br))
    coils = np.power(0.5 + 0.5 * np.sin(br * 560.0 - ba_o), 3.0)
    mech += np.array([0.22, 0.50, 1.05], dtype=np.float32) * (sp_r * coils * 0.58)[..., None]

    bgold = np.array([1.22, 0.86, 0.36], dtype=np.float32)
    bdark = np.array([0.24, 0.14, 0.04], dtype=np.float32)
    rw = 1.0 - smoothstep(0.0055, 0.0072, np.abs(br - 0.060))
    scr = (0.72 + 0.28 * smoothstep(0.2, 0.9, np.cos(ba_o * 12.0)))[..., None]
    step3 = TAU / 3.0
    dspk = np.abs(ba_o - np.round(ba_o / step3) * step3) * br
    spkm = (1.0 - smoothstep(0.0024, 0.0038, dspk)) * (1.0 - smoothstep(0.058, 0.061, br))
    wm = np.maximum(rw, spkm)[..., None]
    wlit = (0.38 + 0.62 * np.power(np.abs(np.cos(ba - light_ang)), 2.0))[..., None]
    mech = mech * (1.0 - wm) + ((bdark * (1.0 - wlit) + bgold * 1.25 * wlit) * scr) * wm

    br_h = 0.010 + 0.011 * np.exp(-((bpx / 0.024) ** 2))
    br_sh = 1.0 - smoothstep(-0.002, 0.006, np.maximum(np.abs(bpy + 0.006) - br_h, np.abs(bpx - 0.004) - 0.078))
    mech *= (1.0 - br_sh * 0.52)[..., None]
    brm = (1.0 - smoothstep(-0.0014, 0.0014, np.maximum(np.abs(bpy) - br_h, np.abs(bpx) - 0.078)))[..., None]
    bre = (1.0 - smoothstep(0.0, 0.004, np.abs(np.abs(bpy) - br_h)))[..., None]
    brt = (0.45 + 0.38 * np.sin(bpx * 160.0))[..., None]
    brc = metal_dark * 1.4 * (1.0 - brt) + metal_base * 1.15 * brt + metal_spec * bre * 0.72
    mech = mech * (1.0 - brm) + brc * brm

    rubym = (1.0 - smoothstep(0.0095, 0.0115, br))[..., None]
    rglint = np.exp(-np.sqrt((bpx + 0.003) ** 2 + (bpy - 0.0035) ** 2) * 280.0)[..., None]
    rt_r = np.clip(1.0 - br / 0.012, 0.0, 1.0)[..., None]
    rubyc = np.array([0.45, 0.015, 0.08], dtype=np.float32) * (1.0 - rt_r) + np.array([1.38, 0.14, 0.34], dtype=np.float32) * rt_r + 1.85 * rglint
    mech = mech * (1.0 - rubym) + rubyc * rubym
    dial_c = dial_c * (1.0 - om) + mech * om

    # 10. Hands
    h_ang = np.float32(2.54 - t_sec * 0.0035)
    m_ang = np.float32(0.58 - t_sec * 0.022)
    s_ang = np.float32(1.24 - t_sec * 0.52)

    for h_a, sx, sy, base_w, tip_w, rear, flen, sh_str in [
        (h_ang, 0.010, -0.012, 0.0135, 0.0010, -0.026, 0.158, 0.48),
        (m_ang, 0.012, -0.015, 0.0108, 0.0008, -0.032, 0.236, 0.50),
    ]:
        c_a, s_a = np.float32(np.cos(h_a)), np.float32(np.sin(h_a))
        pxs, pys = wpx - sx, wpy - sy
        ls = pxs * c_a + pys * s_a
        ws = -pxs * s_a + pys * c_a
        hws = base_w * (1.0 - np.clip(ls / flen, 0.0, 1.0)) + (tip_w + 0.0002) * np.clip(ls / flen, 0.0, 1.0)
        shm = 1.0 - smoothstep(-0.002, 0.005, np.maximum(np.abs(ws) - hws, np.maximum(rear - ls, ls - flen)))
        dial_c *= (1.0 - shm * sh_str)[..., None]

        l0 = wpx * c_a + wpy * s_a
        w0 = -wpx * s_a + wpy * c_a
        hw0 = base_w * (1.0 - np.clip(l0 / flen, 0.0, 1.0)) + tip_w * np.clip(l0 / flen, 0.0, 1.0)
        hm = (1.0 - smoothstep(-0.0013, 0.0013, np.maximum(np.abs(w0) - hw0, np.maximum(rear - l0, l0 - flen))))[..., None]
        fac = smoothstep(-0.0007, 0.0007, w0)[..., None]
        dial_c = dial_c * (1.0 - hm) + (hand_shade * (1.0 - fac) + hand_bright * fac) * hm

    sc, ss = np.float32(np.cos(s_ang)), np.float32(np.sin(s_ang))
    spx, spy = wpx - 0.015, wpy + 0.018
    sls = spx * sc + spy * ss
    sws = -spx * ss + spy * sc
    sshm = 1.0 - smoothstep(-0.0018, 0.0045, np.minimum(
        np.maximum(np.abs(sws) - 0.0024, np.maximum(-0.072 - sls, sls - 0.266)),
        np.abs(np.sqrt((sls + 0.056) ** 2 + sws * sws) - 0.011) - 0.0028,
    ))
    dial_c *= (1.0 - sshm * 0.45)[..., None]

    sl = wpx * sc + wpy * ss
    sw = -wpx * ss + wpy * sc
    shalf = 0.0026 * (1.0 - np.clip((sl + 0.04) / 0.30, 0.0, 1.0)) + 0.0011 * np.clip((sl + 0.04) / 0.30, 0.0, 1.0)
    sm = (1.0 - smoothstep(-0.0011, 0.0011, np.minimum(
        np.maximum(np.abs(sw) - shalf, np.maximum(-0.072 - sl, sl - 0.266)),
        np.abs(np.sqrt((sl + 0.056) ** 2 + sw * sw) - 0.011) - 0.0026,
    )))[..., None]
    sspec = (0.72 + 0.55 * smoothstep(-0.002, 0.002, sw))[..., None]
    dial_c = dial_c * (1.0 - sm) + (sec_col * sspec) * sm

    capm = (1.0 - smoothstep(0.014, 0.0165, r))[..., None]
    clit = (0.35 + 0.65 * smoothstep(-0.015, 0.015, wpx * ldx + wpy * ldy))[..., None]
    phole = (1.0 - smoothstep(0.0045, 0.006, r))[..., None]
    dial_c = dial_c * (1.0 - capm) + ((metal_dark * (1.0 - clit) + metal_spec * clit) * (1.0 - phole * 0.50)) * capm

    # 11. Sapphire crystal glare
    sweep_p = np.float32(np.sin(t_sec * 0.42) * 0.14)
    gcoord = wpx * 0.62 - wpy * 0.78 - 0.08 - sweep_p
    softb = np.exp(-((gcoord / 0.075) ** 2)) * (1.0 - smoothstep(0.10, 0.292, r)) * 0.10
    ar_e = smoothstep(0.225, 0.291, r) * (0.32 + 0.68 * np.maximum(key_dot, 0.0))
    dial_c += np.array([0.96, 0.98, 1.0], dtype=np.float32) * softb[..., None] + ar_tint * (ar_e * 0.15)[..., None]

    col = col * (1.0 - dial_m) + dial_c * dial_m

    rng = np.random.default_rng(200 + ref_idx)
    col += rng.uniform(-0.0022, 0.0022, size=col.shape).astype(np.float32)

    a, b, c, d, e2 = 2.51, 0.03, 2.43, 0.59, 0.14
    mapped = np.clip((col * (a * col + b)) / (col * (c * col + d) + e2), 0.0, 1.0)
    srgb = np.where(mapped <= 0.0031308, mapped * 12.92, 1.055 * np.power(np.maximum(mapped, 1e-6), 1.0 / 2.4) - 0.055)
    return Image.fromarray((np.clip(srgb, 0.0, 1.0) * 255.0 + 0.5).astype(np.uint8), mode="RGB")


if __name__ == "__main__":
    for idx, name in enumerate(("midnight", "salmon", "meteorite")):
        render_still(1440, 900, ref_idx=idx, t_sec=1.6 + idx * 0.9).save(media / f"{name}.webp", quality=86, method=6)
    render_still(1200, 800, ref_idx=0, t_sec=1.6).save(media / "cover.webp", quality=82, method=6)
    render_still(128, 128, ref_idx=0, t_sec=1.6).resize((64, 64), Image.Resampling.LANCZOS).save(media / "icon.png")
    print("Re-baked optimized calibre-maison haute horlogerie stills and icon.")
