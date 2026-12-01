# -*- coding: utf-8 -*-
"""在夹爪附近 0.5m 内，列出每个静态件到“其他静态件”的最近距离，找出最像悬空的件。"""
import bpy, numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
GRIP = np.array([0.52, -1.33, 1.23])
allp = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    if not o.name.startswith("工作台_"): continue
    if o.name == '工作台_台面03': continue
    oe = o.evaluated_get(dg); me = oe.to_mesh()
    if len(me.vertices) == 0: oe.to_mesh_clear(); continue
    M = oe.matrix_world
    vs = np.array([(M @ v.co)[:] for v in me.vertices])
    mn = vs.min(0); mx = vs.max(0); d = mx - mn
    allp.append((o.name, mn, mx, d, vs[::max(1, len(vs)//800)]))
    oe.to_mesh_clear()
near = [p for p in allp if np.linalg.norm((p[1]+p[2])/2 - GRIP) < 0.55 and max(p[3]) > 0.02]
print("### 夹爪 0.55m 内静态件", len(near))
rows = []
for i, (n1,a1,b1,d1,v1) in enumerate(near):
    best = 9e9; who = ''
    for j, (n2,a2,b2,d2,v2) in enumerate(allp):
        if n1 == n2: continue
        # 包围盒快筛
        g = 0.0
        for k in range(3): g += max(0.0, max(a1[k]-b2[k], a2[k]-b1[k]))**2
        if g ** 0.5 > 0.06: continue
        dm = float(np.sqrt(((v1[:,None,:]-v2[None,:,:])**2).sum(-1)).min())
        if dm < best: best = dm; who = n2
    rows.append((best, n1, d1, (a1+b1)/2, who))
rows.sort(key=lambda r: -r[0])
for best, n1, d1, c, who in rows:
    print(f"  {best*1000:6.1f}mm  {n1:16s} [{d1[0]*1000:4.0f}x{d1[1]*1000:4.0f}x{d1[2]*1000:4.0f}] @({c[0]:.3f},{c[1]:.3f},{c[2]:.3f})  最近: {who}")
