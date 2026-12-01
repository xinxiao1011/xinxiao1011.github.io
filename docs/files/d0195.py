# -*- coding: utf-8 -*-
"""霍夫圆检测：对指定块的圆柱面找轴心（轴沿 x）。"""
import bpy, numpy as np

BLK = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend"
bpy.ops.wm.open_mainfile(filepath=BLK)


def faces(name):
    o = bpy.data.objects[name]
    n = len(o.data.polygons)
    nev = np.empty(n * 3, dtype=np.int32); o.data.polygons.foreach_get("vertices", nev)
    nrm = np.empty(n * 3, dtype=np.float64); o.data.polygons.foreach_get("normal", nrm)
    cen = np.empty(n * 3, dtype=np.float64); o.data.polygons.foreach_get("center", cen)
    return nev.reshape(n, 3), nrm.reshape(n, 3), cen.reshape(n, 3)


def hough(name, rmin=0.03, rmax=0.16, zlim=None, ylim=None, nb=0.002):
    _, nrm, cen = faces(name)
    P = cen
    m = np.abs(nrm[:, 0]) < 0.35          # 法线基本在 yz 平面
    if zlim:
        m &= (P[:, 2] > zlim[0]) & (P[:, 2] < zlim[1])
    if ylim:
        m &= (P[:, 1] > ylim[0]) & (P[:, 1] < ylim[1])
    P, N = P[m], nrm[m]
    if len(P) > 6000:
        idx = np.random.default_rng(0).choice(len(P), 6000, replace=False)
        P, N = P[idx], N[idx]
    # 累积：对每个 r，枚举两个方向
    y0, y1 = P[:, 1].min() - 0.2, P[:, 1].max() + 0.2
    z0, z1 = P[:, 2].min() - 0.2, P[:, 2].max() + 0.2
    ny = int((y1 - y0) / nb) + 1
    nz = int((z1 - z0) / nb) + 1
    best = (0, 0, 0, 0)
    for r in np.arange(rmin, rmax, 0.002):
        acc = np.zeros((ny, nz), dtype=np.int32)
        for s in (-1.0, 1.0):
            cy = P[:, 1] - s * r * N[:, 1]
            cz = P[:, 2] - s * r * N[:, 2]
            iy = ((cy - y0) / nb).astype(np.int32)
            iz = ((cz - z0) / nb).astype(np.int32)
            ok = (iy >= 0) & (iy < ny) & (iz >= 0) & (iz < nz)
            np.add.at(acc, (iy[ok], iz[ok]), 1)
        k = np.unravel_index(np.argmax(acc), acc.shape)
        v = acc[k]
        if v > best[0]:
            best = (int(v), y0 + (k[0] + 0.5) * nb, z0 + (k[1] + 0.5) * nb, float(r))
    return best, int(m.sum())


for spec in (
    ("BLK006", None, None, "肩壳(大臂根部)"),
    ("BLK004", (1.40, 1.64), None, "大臂上段/肘"),
    ("BLK011", None, (-1.28, -0.95), "前臂后段"),
    ("BLK005", None, (-1.55, -1.30), "前臂前端/腕"),
    ("BLK007", (0.70, 0.95), None, "底座"),
):
    nm, zl, yl, tag = spec
    (v, cy, cz, r), nsel = hough(nm, zlim=zl, ylim=yl)
    print(f"### {tag} {nm}: 峰值={v}  cy={cy:+.4f} cz={cz:+.4f} r={r:.3f}  (面数 {nsel})")
