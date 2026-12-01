# -*- coding: utf-8 -*-
"""代数圆拟合（Kasa + 迭代裁剪）测轴心。

J1 竖直轴：在 xy 平面拟合（用竖直法线的面）
J2/J3 沿 x 轴：在 yz 平面拟合
腕/法兰：同样沿 x / y
"""
import bpy, numpy as np

bpy.ops.wm.open_mainfile(filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend")


def data(name):
    o = bpy.data.objects[name]
    n = len(o.data.polygons)
    nrm = np.empty(n * 3, dtype=np.float64); o.data.polygons.foreach_get("normal", nrm)
    cen = np.empty(n * 3, dtype=np.float64); o.data.polygons.foreach_get("center", cen)
    return nrm.reshape(n, 3), cen.reshape(n, 3)


def kasa(P, iters=8):
    """P: Nx2。代数圆拟合 + 残差裁剪"""
    x, y = P[:, 0].copy(), P[:, 1].copy()
    keep = np.ones(len(x), bool)
    cx = cy = r = 0.0
    for _ in range(iters):
        A = np.c_[2 * x[keep], 2 * y[keep], np.ones(keep.sum())]
        b = x[keep] ** 2 + y[keep] ** 2
        sol, *_ = np.linalg.lstsq(A, b, rcond=None)
        cx, cy = sol[0], sol[1]
        r = float(np.sqrt(sol[2] + cx * cx + cy * cy))
        res = np.abs(np.hypot(x - cx, y - cy) - r)
        keep = res < max(0.004, np.percentile(res, 60))
    res = np.abs(np.hypot(x[keep] - cx, y[keep] - cy) - r)
    return cx, cy, r, len(res), float(np.sqrt((res ** 2).mean()))


def fit(name, plane, lim, axis_lim, fa=2):
    """plane: 'xy' 或 'yz'。lim: 沿轴方向的范围。axis_lim: 法线主轴分量上限"""
    nrm, cen = data(name)
    if plane == 'xy':
        m = np.abs(nrm[:, 2]) < axis_lim
        pl = np.c_[cen[:, 0], cen[:, 1]]
        a = cen[:, 2]
    else:
        m = np.abs(nrm[:, 0]) < axis_lim
        pl = np.c_[cen[:, 1], cen[:, 2]]
        a = cen[:, fa]
    m &= (a > lim[0]) & (a < lim[1])
    if m.sum() < 200:
        return None
    return kasa(pl[m])


print("### J1 竖直轴 (BLK007 底座圆柱)")
for nm, lim in (("BLK007", (0.72, 0.94)), ("BLK007", (0.75, 0.90)), ("BLK006", (0.93, 1.18))):
    for al in (0.25, 0.4):
        r = fit(nm, 'xy', lim, al)
        if r:
            print(f"   {nm} z{lim} |nz|<{al}: cx={r[0]:.4f} cy={r[1]:.4f} r={r[2]:.4f} n={r[3]} rms={r[4]*1000:.1f}mm")

print("### J2 肩轴 / J3 肘轴 (沿 x)")
for nm, lim in (("BLK004", (1.00, 1.16)), ("BLK004", (1.12, 1.30)), ("BLK006", (0.95, 1.20)),
                ("BLK004", (1.42, 1.62)), ("BLK011", (1.46, 1.66))):
    for al in (0.3, 0.5):
        r = fit(nm, 'yz', lim, al, 2)
        if r:
            print(f"   {nm} z{lim} |nx|<{al}: cy={r[0]:+.4f} cz={r[1]:+.4f} r={r[2]:.4f} n={r[3]} rms={r[4]*1000:.1f}mm")

print("### 腕轴 (沿 x, BLK005 前段)")
for lim in ((-1.53, -1.44), (-1.53, -1.40)):
    for al in (0.3, 0.6):
        r = fit("BLK005", 'yz', lim, al, 1)
        if r:
            print(f"   BLK005 y{lim} |nx|<{al}: cy={r[0]:+.4f} cz={r[1]:+.4f} r={r[2]:.4f} n={r[3]} rms={r[4]*1000:.1f}mm")

print("### 法兰盘范围")
for nm in ("BLK020", "BLK008", "BLK005"):
    o = bpy.data.objects[nm]
    ws = [o.matrix_world @ v.co for v in o.data.vertices]
    print(f"   {nm} y {min(v.y for v in ws):.4f}~{max(v.y for v in ws):.4f}"
          f"  z {min(v.z for v in ws):.4f}~{max(v.z for v in ws):.4f}"
          f"  x {min(v.x for v in ws):.4f}~{max(v.x for v in ws):.4f}")
