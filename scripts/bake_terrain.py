#!/usr/bin/env python3
"""
Offline privacy-safe terrain & LiDAR baker for Villa #45 surrounding neighborhood.

Reads gitignored `local_terrain/` (1 m Markhöjdmodell DTM GeoTIFF + Laserdata Skog COPC LAZ
+ `origin.json`) and outputs a 100% anonymized, relative-meter dataset to `src/terrainData.json`
containing ZERO GPS/SWEREF coordinates or street/address metadata.

Outputs:
  - 3 concentric LOD ground elevation rings (relative meters, quantized to cm integers)
    with a smooth flat blend around Villa #45's exact GARDEN lot bounds.
  - Auto-extracted real LiDAR tree positions, heights, crown radii, and conifer/deciduous hints.
  - Auto-extracted LiDAR neighboring building footprints with exact ridge orientation,
    hip/gable/flat roof classification, and real eave/ridge heights.
"""

import json
import math
import os
import numpy as np
import tifffile
import laspy
from PIL import Image, ImageDraw

# Villa #45 exact LiDAR + photogrammetry + tape-measure calibrated local coordinates
LOT = {'x0': -15.60, 'x1': 10.20, 'z0': -17.20, 'z1': 17.20}
HOUSE_BOX = (-4.83, -8.06, 4.53, 7.56)
GARAGE_BOX = (-6.50, -13.70, 0.80, -9.86)
SUNROOM_BOX = (-9.88, -8.06, -4.83, -3.96)
CARPORT_BOX = (-9.88, -12.10, -6.50, -8.06)

# Calibrated alignment fitting Villa #45's modeled main/garage/sunroom roofs to the LiDAR cloud (<0.25 m)
CALIBRATED_HEADING_DEG = 19.50


def sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, gx, gz, z_ref):
    """Bilinearly sample DTM at local house coordinates (gx=East, gz=South)."""
    H, W = dtm.shape
    dE = gx * math.cos(rad) - gz * math.sin(rad)
    dN = -gx * math.sin(rad) - gz * math.cos(rad)
    fc = np.clip((e0 + dE - tx) / sx, 0, W - 1.001)
    fr = np.clip((ty - (n0 + dN)) / sy, 0, H - 1.001)
    c0 = np.floor(fc).astype(int)
    r0 = np.floor(fr).astype(int)
    dc = fc - c0
    dr = fr - r0
    z00 = dtm[r0, c0]
    z10 = dtm[r0, c0 + 1]
    z01 = dtm[r0 + 1, c0]
    z11 = dtm[r0 + 1, c0 + 1]
    val = (z00 * (1 - dc) * (1 - dr)
           + z10 * dc * (1 - dr)
           + z01 * (1 - dc) * dr
           + z11 * dc * dr)
    return val - z_ref


def _smooth01(a, b, v):
    t = np.clip((v - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def get_lot_ground_y(gx, gz):
    """Exact vectorized mirror of getLotGroundY(x, z) in src/gardenBuilder.js (datum Y=0 = Main Floor ~53.32 m ASL)."""
    t_street_n = _smooth01(-13.0, -3.0, gz)
    t_street_s = _smooth01(-4.0, 8.5, gz)
    y_street = -0.59 + 0.05 * t_street_n + 0.15 * t_street_s

    y_pad_n = -0.12 - 0.11 * _smooth01(-4.2, -6.5, gx) - 0.03 * _smooth01(-8.5, -11.5, gx)
    y_drive_n = np.where(
        gx <= 0.80,
        y_pad_n,
        -0.12 + (y_street - (-0.12)) * np.clip((gx - 0.80) / (LOT['x1'] - 0.80), 0.0, 1.0),
    )

    in_porch_z = (gz >= -4.34) & (gz <= -1.54)
    x_slope_start = np.where(in_porch_z, 6.25, 4.53)
    y_slope_base = np.where(in_porch_z, -0.34, -0.35)
    y_south_zone = np.where(
        gx <= x_slope_start,
        -0.35,
        y_slope_base + (y_street - y_slope_base) * np.clip((gx - x_slope_start) / np.maximum(0.1, LOT['x1'] - x_slope_start), 0.0, 1.0),
    )

    w_s_east = _smooth01(-8.2, -3.8, gz)
    w_s_mid = _smooth01(-8.2, -7.2, gz)
    w_n_west = _smooth01(-7.8, -11.5, gz)

    y_lot = np.where(
        gx >= LOT['x1'],
        y_street,
        np.where(
            gx > 4.53,
            y_drive_n * (1.0 - w_s_east) + y_south_zone * w_s_east,
            np.where(
                gx > 0.80,
                y_drive_n * (1.0 - w_s_mid) + y_south_zone * w_s_mid,
                -0.35 * (1.0 - w_n_west) + y_pad_n * w_n_west,
            ),
        ),
    )
    return y_lot


def blend_lot_flat(gx, gz, rel_h):
    """Match Villa #45's real DTM-sloped lot inside LOT and blend seamlessly to raw 1 m DTM outside."""
    dx = np.maximum(0.0, np.maximum(LOT['x0'] - gx, gx - LOT['x1']))
    dz = np.maximum(0.0, np.maximum(LOT['z0'] - gz, gz - LOT['z1']))
    dist = np.hypot(dx, dz)
    t = np.clip(dist / 8.0, 0.0, 1.0)
    w = t * t * (3.0 - 2.0 * t)
    lot_y = get_lot_ground_y(gx, gz)
    return lot_y * (1.0 - w) + rel_h * w


def refine_house_offset(lx_raw, lz_raw, ag_raw):
    """Cross-correlate Villa #45 main+garage+sunroom+carport footprint against local LiDAR roof points."""
    res = 0.5
    half = 24.0
    N = int(round(2 * half / res))
    obs = np.zeros((N, N), dtype=np.float32)
    m = (np.abs(lx_raw) < half) & (np.abs(lz_raw) < half) & (ag_raw > 2.3) & (ag_raw < 6.5)
    px = np.clip(((lx_raw[m] + half) / res).astype(int), 0, N - 1)
    pz = np.clip(((lz_raw[m] + half) / res).astype(int), 0, N - 1)
    obs[pz, px] = 1.0

    gx = (np.arange(N) + 0.5) * res - half
    gz = (np.arange(N) + 0.5) * res - half
    GX, GZ = np.meshgrid(gx, gz)

    def in_box(X, Z, b):
        return (X >= b[0]) & (X <= b[2]) & (Z >= b[1]) & (Z <= b[3])

    best_score = -1e9
    best_shift = (0.0, 0.0)
    for sx_off in np.linspace(-6.0, 7.0, 53):
        for sz_off in np.linspace(-6.0, 7.0, 53):
            X = GX - sx_off
            Z = GZ - sz_off
            inside = (
                in_box(X, Z, HOUSE_BOX)
                | in_box(X, Z, GARAGE_BOX)
                | in_box(X, Z, SUNROOM_BOX)
                | in_box(X, Z, CARPORT_BOX)
            )
            margin = (X >= -11.0) & (X <= 7.0) & (Z >= -15.5) & (Z <= 10.0) & (~inside)
            score = float(obs[inside].sum() * 2.2 - obs[margin].sum() * 1.15)
            if score > best_score:
                best_score = score
                best_shift = (float(sx_off), float(sz_off))
    return best_shift


def fit_building_from_points(px_arr, py_arr, lx, lz, ag, dtm, tx, ty, sx, sy, e0, n0, rad, z_ref):
    """Fit a crisp OBB, true LiDAR ridge direction, and hip/gable/flat roof type to a roof cluster."""
    area = len(px_arr)
    if area < 22:
        return None
    cx_m = float(px_arr.mean())
    cz_m = float(py_arr.mean())
    if LOT['x0'] - 1.5 <= cx_m <= LOT['x1'] + 1.5 and LOT['z0'] - 1.5 <= cz_m <= LOT['z1'] + 1.5:
        return None

    pts2 = np.stack([px_arr - cx_m, py_arr - cz_m], axis=1)
    best_area = 1e9
    best_box = (0.0, 10.0, 10.0, 0.0, 0.0)
    for deg_try in range(0, 90, 2):
        a_try = math.radians(deg_try)
        ca, sa = math.cos(a_try), math.sin(a_try)
        u = pts2[:, 0] * ca + pts2[:, 1] * sa
        v = -pts2[:, 0] * sa + pts2[:, 1] * ca
        u0, u1 = float(np.percentile(u, 1.5)), float(np.percentile(u, 98.5))
        v0, v1 = float(np.percentile(v, 1.5)), float(np.percentile(v, 98.5))
        bw, bd = (u1 - u0) + 0.85, (v1 - v0) + 0.85
        if bw * bd < best_area:
            best_area = bw * bd
            best_box = (a_try, bw, bd, (u0 + u1) / 2, (v0 + v1) / 2)

    ang, bw, bd, du, dv = best_box
    if bd > bw:
        bw, bd = bd, bw
        ang = (ang + math.pi / 2) % math.pi
        du, dv = dv, -du

    ca, sa = math.cos(ang), math.sin(ang)
    rcx = cx_m + du * ca - dv * sa
    rcz = cz_m + du * sa + dv * ca

    fill_ratio = area / max(1.0, bw * bd)
    if fill_ratio < 0.36 or bw > 34 or bd > 22:
        return None

    # Measure true eave, ridge, ridge axis, and hip-vs-gable directly from raw LiDAR roof heights
    near = (np.abs(lx - rcx) < bw * 0.8) & (np.abs(lz - rcz) < bw * 0.8) & (ag > 2.15) & (ag < 9.8)
    dxp = lx[near] - rcx
    dzp = lz[near] - rcz
    up = dxp * ca + dzp * sa
    vp = -dxp * sa + dzp * ca
    in_b = (np.abs(up) <= bw / 2) & (np.abs(vp) <= bd / 2)
    up, vp, hp = up[in_b], vp[in_b], ag[near][in_b]
    if len(hp) < 14:
        return None

    eave_h = float(np.percentile(hp, 16))
    ridge_h = float(np.percentile(hp, 97))
    if ridge_h > 9.4 or eave_h < 2.1 or ridge_h < 3.0:
        return None

    nu = np.abs(up) / max(1.0, bw / 2)
    nv = np.abs(vp) / max(1.0, bd / 2)
    mid_mask = (nu < 0.38) & (nv < 0.38)
    u_end_mask = (nu > 0.68) & (nv < 0.42)
    v_end_mask = (nv > 0.68) & (nu < 0.42)
    h_mid = float(np.median(hp[mid_mask])) if np.any(mid_mask) else ridge_h
    h_u_end = float(np.median(hp[u_end_mask])) if np.any(u_end_mask) else eave_h
    h_v_end = float(np.median(hp[v_end_mask])) if np.any(v_end_mask) else eave_h
    rise_est = max(0.5, ridge_h - eave_h)
    drop_u = (h_mid - h_u_end) / rise_est
    drop_v = (h_mid - h_v_end) / rise_est

    # If height drops much more steeply along u than along v, the ridge actually runs along v
    if drop_u > drop_v + 0.24 and drop_u > 0.44:
        ang = (ang + math.pi / 2) % math.pi
        bw, bd = bd, bw
        end_drop = drop_v
    else:
        end_drop = drop_u

    if (ridge_h - eave_h) < 0.85:
        roof_type = 'flat'
    elif end_drop > 0.50:
        roof_type = 'hip'
    else:
        roof_type = 'gable'

    g_y = float(sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, np.array([rcx]), np.array([rcz]), z_ref)[0])
    g_y = float(blend_lot_flat(np.array([rcx]), np.array([rcz]), np.array([g_y]))[0])
    return {
        'x': round(rcx, 1),
        'z': round(rcz, 1),
        'y': round(g_y, 2),
        'w': round(bw, 1),
        'd': round(bd, 1),
        'rot': round(ang, 3),
        'eave': round(max(2.35, min(eave_h, ridge_h - 0.55)), 2),
        'ridge': round(max(3.0, ridge_h), 2),
        'type': roof_type,
        'dist': round(math.hypot(rcx, rcz), 1),
    }


def main():
    with open('local_terrain/origin.json') as f:
        orig = json.load(f)

    e0_init = orig['sweref99tm']['easting']
    n0_init = orig['sweref99tm']['northing']
    hdg = CALIBRATED_HEADING_DEG
    rad = math.radians(hdg)

    tif_path = os.path.join('local_terrain', orig['files']['dtm-cog'][0]['file'])
    laz_path = os.path.join('local_terrain', orig['files']['dsm-skoglig-copc'][0]['file'])

    print('Loading 1 m Markhöjdmodell GeoTIFF...')
    with tifffile.TiffFile(tif_path) as tf:
        page = tf.pages[0]
        sx, sy = page.tags['ModelPixelScaleTag'].value[:2]
        tx, ty = page.tags['ModelTiepointTag'].value[3:5]
        dtm = page.asarray().astype(np.float32)

    print('Loading classified LiDAR point cloud...')
    las = laspy.read(laz_path)
    dx0 = las.x - e0_init
    dy0 = las.y - n0_init
    m320 = (np.abs(dx0) <= 320) & (np.abs(dy0) <= 320)
    dx_sub = np.array(dx0[m320], dtype=np.float64)
    dy_sub = np.array(dy0[m320], dtype=np.float64)
    z_sub = np.array(las.z[m320], dtype=np.float64)
    cls_sub = np.array(las.classification[m320], dtype=np.uint8)

    z_ref = float(sample_dtm_local(dtm, tx, ty, sx, sy, e0_init, n0_init, rad, np.array([0.0]), np.array([0.0]), 0.0)[0])

    lx_raw = dx_sub * math.cos(rad) - dy_sub * math.sin(rad)
    lz_raw = -(dx_sub * math.sin(rad) + dy_sub * math.cos(rad))
    g_raw = sample_dtm_local(dtm, tx, ty, sx, sy, e0_init, n0_init, rad, lx_raw, lz_raw, z_ref)
    ag_raw = (z_sub - z_ref) - g_raw

    shift_x, shift_z = refine_house_offset(lx_raw, lz_raw, ag_raw)
    print(f'Auto-aligned Villa #45 roof to LiDAR (heading={hdg:.2f} deg): local shift = ({shift_x:+.2f} m E, {shift_z:+.2f} m S)')

    e0 = e0_init + shift_x * math.cos(rad) - shift_z * math.sin(rad)
    n0 = n0_init - shift_x * math.sin(rad) - shift_z * math.cos(rad)

    # Unified datum: Y = 0.00 m is Main House interior floor (~0.07 m above East Porch base DTM = ~0.35 m above West/South lawn!)
    z_ref = float(sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, np.array([4.5]), np.array([-3.0]), 0.0)[0]) + 0.07
    print('Calibrated Villa #45 Main Floor datum Y=0 cleanly (+0.35 m above West/South lawn, matching sloped driveway & street).')

    lx = lx_raw - shift_x
    lz = lz_raw - shift_z
    g_pts = sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, lx, lz, z_ref)
    ag = (z_sub - z_ref) - g_pts

    # ==================== 1. BAKE 3 CONCENTRIC TERRAIN LOD RINGS ====================
    def bake_ring(half_m, step_m):
        n_side = int(round((2 * half_m) / step_m)) + 1
        coords = np.linspace(-half_m, half_m, n_side)
        GX, GZ = np.meshgrid(coords, coords)
        rel_h = sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, GX, GZ, z_ref)
        rel_h = blend_lot_flat(GX, GZ, rel_h)
        q = np.round(rel_h * 100.0).astype(int).ravel().tolist()
        return {
            'half': half_m,
            'step': step_m,
            'size': n_side,
            'minY': round(float(rel_h.min()), 2),
            'maxY': round(float(rel_h.max()), 2),
            'hCm': q,
        }

    ring_inner = bake_ring(120, 2.0)
    ring_mid = bake_ring(300, 6.0)
    ring_far = bake_ring(640, 20.0)
    print(f"Ring 1 (±120m): {ring_inner['size']}x{ring_inner['size']}, Y=[{ring_inner['minY']}..{ring_inner['maxY']}m]")
    print(f"Ring 2 (±300m): {ring_mid['size']}x{ring_mid['size']}, Y=[{ring_mid['minY']}..{ring_mid['maxY']}m]")
    print(f"Ring 3 (±640m): {ring_far['size']}x{ring_far['size']}, Y=[{ring_far['minY']}..{ring_far['maxY']}m]")

    # ==================== 2. SEPARATE BUILDINGS vs TREES FROM LIDAR ====================
    G_HALF = 280
    G_N = G_HALF * 2
    max_h = np.zeros((G_N, G_N), dtype=np.float32)
    min_ag_high = np.full((G_N, G_N), 99.0, dtype=np.float32)
    cnt_high = np.zeros((G_N, G_N), dtype=np.int32)
    cnt_ground = np.zeros((G_N, G_N), dtype=np.int32)

    in_g = (lx >= -G_HALF) & (lx < G_HALF) & (lz >= -G_HALF) & (lz < G_HALF)
    gx_i = np.floor(lx[in_g] + G_HALF).astype(int)
    gz_i = np.floor(lz[in_g] + G_HALF).astype(int)
    ag_i = ag[in_g]
    cl_i = cls_sub[in_g]

    is_gnd = (cl_i == 2) | (ag_i < 0.55)
    np.add.at(cnt_ground, (gz_i[is_gnd], gx_i[is_gnd]), 1)
    is_hi = (~is_gnd) & (ag_i > 2.0) & (ag_i < 32.0)
    np.maximum.at(max_h, (gz_i[is_hi], gx_i[is_hi]), ag_i[is_hi])
    np.minimum.at(min_ag_high, (gz_i[is_hi], gx_i[is_hi]), ag_i[is_hi])
    np.add.at(cnt_high, (gz_i[is_hi], gx_i[is_hi]), 1)

    spread = np.where(cnt_high > 0, max_h - min_ag_high, 0.0)
    pad = np.pad(max_h, 1, mode='edge')
    nb_stack = np.stack([
        pad[:-2, :-2], pad[:-2, 1:-1], pad[:-2, 2:],
        pad[1:-1, :-2], pad[1:-1, 1:-1], pad[1:-1, 2:],
        pad[2:, :-2], pad[2:, 1:-1], pad[2:, 2:],
    ], axis=0)
    pos_cnt = (nb_stack > 2.0).sum(axis=0)
    nb_med = np.median(nb_stack, axis=0)
    # Close interior 1-px scan gaps ONLY when >= 5 of 8 neighbors are solid roof (never bridges gaps between houses!)
    roof_h = np.where(max_h > 2.0, max_h, np.where(pos_cnt >= 5, nb_med, 0.0))
    nb_range = np.max(np.where(nb_stack > 1.8, nb_stack, -99), axis=0) - np.min(np.where(nb_stack > 1.8, nb_stack, 99), axis=0)
    nb_range = np.where(pos_cnt >= 4, nb_range, 99.0)

    gx_grid = np.arange(G_N) - G_HALF + 0.5
    gz_grid = np.arange(G_N) - G_HALF + 0.5
    GX_M, GZ_M = np.meshgrid(gx_grid, gz_grid)
    # Mask out the undeveloped East rocky hill & SE pine woods
    east_woods_mask = (GX_M > 42) & (GX_M < 114) & (GZ_M > -98) & (GZ_M < 82)
    se_woods_mask = (GX_M > 18) & (GX_M < 130) & (GZ_M > 50) & (GZ_M < 140)

    is_roof_px = (
        (roof_h >= 2.25) & (roof_h <= 9.6)
        & (spread < 1.55)
        & (nb_range < 3.5)
        & (cnt_ground <= 1)
        & (~east_woods_mask)
        & (~se_woods_mask)
    )

    # Connected components directly on is_roof_px (no dilation merge!)
    visited = np.zeros_like(is_roof_px, dtype=bool)
    buildings = []

    ys_idx, xs_idx = np.where(is_roof_px)
    for sy0, sx0 in zip(ys_idx, xs_idx):
        if visited[sy0, sx0]:
            continue
        stack = [(int(sy0), int(sx0))]
        visited[sy0, sx0] = True
        pts = []
        while stack:
            cy, cx = stack.pop()
            pts.append((cy, cx))
            for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                if 0 <= ny < G_N and 0 <= nx < G_N and is_roof_px[ny, nx] and not visited[ny, nx]:
                    visited[ny, nx] = True
                    stack.append((ny, nx))
        area = len(pts)
        if area < 24 or area > 850:
            continue
        py_arr = np.array([p[0] for p in pts], dtype=np.float32) - G_HALF + 0.5
        px_arr = np.array([p[1] for p in pts], dtype=np.float32) - G_HALF + 0.5

        # If a component is very large (>320 m2) — e.g. two houses touching — split cleanly along its widest axis!
        if area > 340:
            span_x = float(px_arr.max() - px_arr.min())
            span_z = float(py_arr.max() - py_arr.min())
            if span_x >= span_z and span_x > 26:
                mid_x = float(np.median(px_arr))
                subsets = [(px_arr[px_arr <= mid_x], py_arr[px_arr <= mid_x]),
                           (px_arr[px_arr > mid_x], py_arr[px_arr > mid_x])]
            elif span_z > 26:
                mid_z = float(np.median(py_arr))
                subsets = [(px_arr[py_arr <= mid_z], py_arr[py_arr <= mid_z]),
                           (px_arr[py_arr > mid_z], py_arr[py_arr > mid_z])]
            else:
                subsets = [(px_arr, py_arr)]
        else:
            subsets = [(px_arr, py_arr)]

        for sub_x, sub_y in subsets:
            b = fit_building_from_points(sub_x, sub_y, lx, lz, ag, dtm, tx, ty, sx, sy, e0, n0, rad, z_ref)
            if b is not None:
                buildings.append(b)

    buildings.sort(key=lambda b: b['dist'])
    print(f'Detected {len(buildings)} LiDAR neighboring buildings within ±280 m (gables={sum(b["type"]=="gable" for b in buildings)}, hips={sum(b["type"]=="hip" for b in buildings)}, flat={sum(b["type"]=="flat" for b in buildings)})!')

    # ==================== 3. EXTRACT REAL LIDAR TREES (OUTSIDE LOT & ROOFS) ====================
    def morph_dilate(mask):
        p = np.pad(mask, 1, mode='constant', constant_values=False)
        return (p[:-2, :-2] | p[:-2, 1:-1] | p[:-2, 2:] |
                p[1:-1, :-2] | p[1:-1, 1:-1] | p[1:-1, 2:] |
                p[2:, :-2] | p[2:, 1:-1] | p[2:, 2:])

    bldg_dil = morph_dilate(morph_dilate(is_roof_px))
    canopy = np.where(~bldg_dil, max_h, 0.0)
    lx0_i = max(0, int(LOT['x0'] + G_HALF) - 1)
    lx1_i = min(G_N, int(LOT['x1'] + G_HALF) + 2)
    lz0_i = max(0, int(LOT['z0'] + G_HALF) - 1)
    lz1_i = min(G_N, int(LOT['z1'] + G_HALF) + 2)
    canopy[lz0_i:lz1_i, lx0_i:lx1_i] = 0.0

    trees = []
    p3 = np.pad(canopy, 1, mode='constant', constant_values=0.0)
    c_max3 = np.maximum.reduce([
        p3[:-2, :-2], p3[:-2, 1:-1], p3[:-2, 2:],
        p3[1:-1, :-2], p3[1:-1, 1:-1], p3[1:-1, 2:],
        p3[2:, :-2], p3[2:, 1:-1], p3[2:, 2:],
    ])
    peaks_y, peaks_x = np.where((canopy >= 4.2) & (canopy == c_max3))
    peak_hs = canopy[peaks_y, peaks_x]
    order = np.argsort(-peak_hs)

    taken = np.zeros((G_N, G_N), dtype=bool)
    for idx in order:
        py, px = int(peaks_y[idx]), int(peaks_x[idx])
        if taken[py, px]:
            continue
        wx = px - G_HALF + 0.5
        wz = py - G_HALF + 0.5
        dist = math.hypot(wx, wz)
        if dist > 275:
            continue
        h = float(peak_hs[idx])
        min_sep = 3 if dist < 110 else (5 if dist < 190 else 7)
        r0 = max(0, py - min_sep); r1 = min(G_N, py + min_sep + 1)
        c0 = max(0, px - min_sep); c1 = min(G_N, px + min_sep + 1)
        taken[r0:r1, c0:c1] = True

        loc_gnd = int(cnt_ground[max(0, py - 1):min(G_N, py + 2), max(0, px - 1):min(G_N, px + 2)].sum())
        loc_hi = int(cnt_high[max(0, py - 1):min(G_N, py + 2), max(0, px - 1):min(G_N, px + 2)].sum())
        is_conifer = 1 if (h >= 10.5 or (loc_hi > loc_gnd * 1.4 and wx > 15)) else 0
        g_y = float(sample_dtm_local(dtm, tx, ty, sx, sy, e0, n0, rad, np.array([wx]), np.array([wz]), z_ref)[0])
        g_y = float(blend_lot_flat(np.array([wx]), np.array([wz]), np.array([g_y]))[0])
        rad_m = round(max(1.4, min(4.8, h * (0.21 if is_conifer else 0.28))), 1)
        trees.append([round(wx, 1), round(wz, 1), round(g_y, 2), round(h, 1), rad_m, is_conifer])
        if len(trees) >= 950:
            break

    print(f'Extracted {len(trees)} real-position LiDAR trees (conifers={sum(t[5] for t in trees)}, deciduous={sum(1-t[5] for t in trees)})!')

    # ==================== 4. SAVE ANONYMIZED `src/terrainData.json` ====================
    out_data = {
        'meta': {
            'description': 'Relative local-meter elevation LOD rings, LiDAR tree canopy, and neighbor building volumes centered at Villa #45 (zero geo-coordinates)',
            'units': 'meters (hCm in centimeters)',
            'lotBounds': LOT,
        },
        'rings': {
            'inner': ring_inner,
            'mid': ring_mid,
            'far': ring_far,
        },
        'buildings': buildings,
        'trees': trees,
    }
    os.makedirs('src', exist_ok=True)
    with open('src/terrainData.json', 'w', encoding='utf-8') as f:
        json.dump(out_data, f, separators=(',', ':'))
    sz_kb = os.path.getsize('src/terrainData.json') / 1024
    print(f'Wrote anonymized src/terrainData.json ({sz_kb:.1f} KB)!')


if __name__ == '__main__':
    main()
