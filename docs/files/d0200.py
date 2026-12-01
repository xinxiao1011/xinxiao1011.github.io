# -*- coding: utf-8 -*-
"""比对：旧补件（z 下移 0.173）与新模型 216 块，判断哪些补件已被覆盖。"""
import bpy, json
from mathutils import Vector

DZ = -0.1726
BLK = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.blend"
OLD = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"

bpy.ops.wm.open_mainfile(filepath=BLK)
blocks = []
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.name.startswith("BLK"):
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in bb) for i in range(3)]
    mx = [max(v[i] for v in bb) for i in range(3)]
    blocks.append((o.name, mn, mx))

props = []
bpy.ops.wm.open_mainfile(filepath=OLD)
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.name.startswith("补_"):
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in bb) for i in range(3)]
    mx = [max(v[i] for v in bb) for i in range(3)]
    mn[2] += DZ; mx[2] += DZ
    props.append((o.name, mn, mx))

print(f"### 新块 {len(blocks)}  补件 {len(props)}")


def hit(p, dsz=0.035, dc=0.055):
    """补件与新块：三维尺寸接近 且 中心距离近 -> 视为同一物体"""
    c = [(p[1][i] + p[2][i]) / 2 for i in range(3)]
    sz = [p[2][i] - p[1][i] for i in range(3)]
    for nm, mn, mx in blocks:
        bc = [(mn[i] + mx[i]) / 2 for i in range(3)]
        bsz = [mx[i] - mn[i] for i in range(3)]
        if sum((c[i] - bc[i]) ** 2 for i in range(3)) ** 0.5 > dc:
            continue
        if all(abs(sz[i] - bsz[i]) < dsz for i in range(3)):
            return nm
    return None


import collections
cov = collections.Counter()
miss = collections.Counter()
for p in props:
    nm = hit(p)
    pref = p[0].split('_')[1] if '_' in p[0] else p[0]
    if nm:
        cov[pref] += 1
    else:
        miss[pref] += 1
print("\n### 已被新模型覆盖的补件（按前缀）")
for k, v in cov.most_common():
    print(f"  {k:14s} 覆盖 {v:3d}")
print("\n### 新模型没有、需要保留的补件（按前缀）")
for k, v in miss.most_common():
    print(f"  {k:14s} 保留 {v:3d}")

print("\n### 保留明细")
for p in props:
    if hit(p) is None:
        sz = [round(p[2][i] - p[1][i], 3) for i in range(3)]
        print(f"  {p[0]:26s} x{p[1][0]:.3f}~{p[2][0]:.3f} y{p[1][1]:.3f}~{p[2][1]:.3f} z{p[1][2]:.3f}~{p[2][2]:.3f} {sz}")
