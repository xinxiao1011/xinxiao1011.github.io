# -*- coding: utf-8 -*-
"""分析主体网格在机械臂区域的截面，定位肩/肘/腕与颈缩位置。"""
import bpy
from mathutils import Vector

SCENE = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
bpy.ops.wm.open_mainfile(filepath=SCENE)
big = max([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: len(o.data.polygons))
me = big.data
mw = big.matrix_world

# 机械臂候选区域（先用保守窗口）
X0, X1 = 0.30, 0.68
Y0, Y1 = -1.75, -0.30
pts = []
for v in me.vertices:
    w = mw @ v.co
    if X0 < w.x < X1 and Y0 < w.y < Y1 and 0.85 < w.z < 1.75:
        pts.append((w.x, w.y, w.z))
print("### 区域内顶点", len(pts))

print("\n### 沿 Z 分层（20mm）：n  x范围  y范围")
import collections
steps = collections.defaultdict(list)
for x, y, z in pts:
    steps[round(z, 3) // 0.02].append((x, y, z))
for k in sorted(steps):
    a = steps[k]
    xs = [p[0] for p in a]; ys = [p[1] for p in a]
    print(f"z={(k*0.02+0.01):.2f}  n={len(a):6d}  x {min(xs):.3f}~{max(xs):.3f}  y {min(ys):.3f}~{max(ys):.3f}")

print("\n### 沿 Y 分层（20mm）")
steps = collections.defaultdict(list)
for x, y, z in pts:
    steps[round(y, 3) // 0.02].append((x, y, z))
for k in sorted(steps):
    a = steps[k]
    xs = [p[0] for p in a]; zs = [p[2] for p in a]
    print(f"y={(k*0.02+0.01):.2f}  n={len(a):6d}  x {min(xs):.3f}~{max(xs):.3f}  z {min(zs):.3f}~{max(zs):.3f}")
