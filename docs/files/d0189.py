# -*- coding: utf-8 -*-
"""对机械臂关键块做 yz 平面圆拟合，求 J2 / J3 轴心（轴沿 x）。"""
import bpy, numpy as np
from mathutils import Vector

BLK = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.blend"
bpy.ops.wm.open_mainfile(filepath=BLK)


def pts(name):
    o = bpy.data.objects.get(name)
    n = len(o.data.vertices)
    a = np.empty(n * 3, dtype=np.float64)
    o.data.vertices.foreach_get("co", a)
    return a.reshape(n, 3)


def fit_circle(P):
    """代数圆拟合，返回 (cy, cz, r, 残差rms)"""
    y, z = P[:, 0], P[:, 1]
    A = np.column_stack([y, z, np.ones(len(y))])
    b = -(y * y + z * z)
    sol, *_ = np.linalg.lstsq(A, b, rcond=None)
    cy, cz = -sol[0] / 2, -sol[1] / 2
    r = np.sqrt(max(cy * cy + cz * cz - sol[2], 0))
    res = np.abs(np.hypot(y - cy, z - cz) - r)
    return cy, cz, r, float(res.mean()), float(np.percentile(res, 90))


print("### 大臂根部（求 J2）：BLK005 按 z 窗口")
P = pts("BLK005")
for lo, hi in ((0.93, 1.00), (0.94, 1.04), (0.95, 1.08), (0.96, 1.12), (0.98, 1.16)):
    m = (P[:, 2] > lo) & (P[:, 2] < hi)
    if m.sum() < 200:
        continue
    Q = P[m][:, 1:]
    cy, cz, r, e1, e2 = fit_circle(Q)
    print(f"  z {lo:.2f}~{hi:.2f} n={m.sum():6d}  cy={cy:+.4f} cz={cz:+.4f} r={r:.4f} rms={e1:.4f} p90={e2:.4f}")

print("\n### 肘部（求 J3）：BLK011 按 y 窗口（后段）")
P = pts("BLK011")
for lo, hi in ((-1.10, -0.96), (-1.20, -0.96), (-1.26, -0.96), (-1.26, -1.10)):
    m = (P[:, 1] > lo) & (P[:, 1] < hi)
    if m.sum() < 200:
        continue
    Q = P[m][:, 1:]
    cy, cz, r, e1, e2 = fit_circle(Q)
    print(f"  y {lo:.2f}~{hi:.2f} n={m.sum():6d}  cy={cy:+.4f} cz={cz:+.4f} r={r:.4f} rms={e1:.4f} p90={e2:.4f}")

print("\n### 大臂上段（求 J3 的另一路）：BLK004 顶部弧")
P = pts("BLK004")
for lo, hi in ((1.45, 1.64), (1.50, 1.64), (1.53, 1.62)):
    m = (P[:, 2] > lo) & (P[:, 2] < hi)
    if m.sum() < 200:
        continue
    Q = P[m][:, 1:]
    cy, cz, r, e1, e2 = fit_circle(Q)
    print(f"  z {lo:.2f}~{hi:.2f} n={m.sum():6d}  cy={cy:+.4f} cz={cz:+.4f} r={r:.4f} rms={e1:.4f} p90={e2:.4f}")

print("\n### 底座回转（求 J1）：BLK007 中部轮廓")
P = pts("BLK007")
for lo, hi in ((0.72, 0.86), (0.74, 0.92), (0.80, 0.94)):
    m = (P[:, 2] > lo) & (P[:, 2] < hi)
    if m.sum() < 200:
        continue
    # xy 平面圆拟合
    xy, _ = P[m][:, :2], None
    x, y = xy[:, 0], xy[:, 1]
    A = np.column_stack([x, y, np.ones(len(x))])
    b = -(x * x + y * y)
    sol, *_ = np.linalg.lstsq(A, b, rcond=None)
    cx, cy = -sol[0] / 2, -sol[1] / 2
    r = np.sqrt(max(cx * cx + cy * cy - sol[2], 0))
    res = np.abs(np.hypot(x - cx, y - cy) - r)
    print(f"  z {lo:.2f}~{hi:.2f} n={m.sum():6d}  cx={cx:+.4f} cy={cy:+.4f} r={r:.4f} rms={res.mean():.4f} p90={np.percentile(res,90):.4f}")

print("\n### 腕部 / 法兰")
for nm in ("BLK008", "BLK019", "BLK006"):
    P = pts(nm)
    print(f"  {nm}  y {P[:,1].min():.4f}~{P[:,1].max():.4f}  z {P[:,2].min():.4f}~{P[:,2].max():.4f}  x {P[:,0].min():.4f}~{P[:,0].max():.4f}")
