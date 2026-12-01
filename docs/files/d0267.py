# -*- coding: utf-8 -*-
"""全场景：每个静态件到最近静态件的距离 > 3mm 的，列出来（含最近件名）。"""
import bpy, numpy as np
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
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
    allp.append((o.name, mn, mx, d, vs[::max(1, len(vs)//700)]))
    oe.to_mesh_clear()
print("### 静态件", len(allp))
res = []
for i, (n1, a1, b1, d1, v1) in enumerate(allp):
    if max(d1) < 0.016: continue
    best = 9e9; who = ''
    for j, (n2, a2, b2, d2, v2) in enumerate(allp):
        if i == j: continue
        g = 0.0
        for k in range(3): g += max(0.0, max(a1[k]-b2[k], a2[k]-b1[k]))**2
        if g ** 0.5 >= best: continue
        dm = float(np.sqrt(((v1[:,None,:]-v2[None,:,:])**2).sum(-1)).min())
        if dm < best: best = dm; who = n2
    if best > 0.003:
        res.append((best, n1, d1, (a1+b1)/2, who))
res.sort(key=lambda r: -r[0])
print("### 间隙>3mm 的件", len(res))
for best, n1, d1, c, who in res:
    print(f"  {best*1000:6.1f}mm  {n1:16s} [{d1[0]*1000:4.0f}x{d1[1]*1000:4.0f}x{d1[2]*1000:4.0f}] @({c[0]:.3f},{c[1]:.3f},{c[2]:.3f}) 最近: {who}")
