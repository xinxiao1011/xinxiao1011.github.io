# -*- coding: utf-8 -*-
"""找“看起来该连在一起却有空隙”的零件对：包围盒预筛 + 顶点级最近距离。"""
import bpy, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()

items = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    if o.name.startswith(("补_", "机械臂_", "关节_")): continue
    if o.name == '工作台_台面03': continue
    oe = o.evaluated_get(dg); me = oe.to_mesh()
    if len(me.vertices) == 0: oe.to_mesh_clear(); continue
    M = oe.matrix_world
    vs = np.array([ (M @ v.co)[:] for v in me.vertices ])
    mn = vs.min(0); mx = vs.max(0); d = mx - mn
    if max(d) < 0.014: oe.to_mesh_clear(); continue
    items.append((o.name, mn, mx, vs))
    oe.to_mesh_clear()

print("### 参与分析", len(items))

def gap(mn1,mx1,mn2,mx2):
    g = 0.0
    for i in range(3):
        g += max(0.0, max(mn1[i]-mx2[i], mn2[i]-mx1[i]))**2
    return g ** 0.5

out = []
for i in range(len(items)):
    n1,a1,b1,v1 = items[i]
    for j in range(i+1, len(items)):
        n2,a2,b2,v2 = items[j]
        if gap(a1,b1,a2,b2) > 0.045: continue
        # 顶点级：v2 -> v1 的最小距离（各取 1200 点采样加速）
        s1 = v1[::max(1,len(v1)//1200)]
        s2 = v2[::max(1,len(v2)//1200)]
        dm = np.sqrt(((s1[:,None,:]-s2[None,:,:])**2).sum(-1)).min()
        if 0.002 < dm < 0.040:
            out.append((dm, n1, n2))
out.sort()
print("### 候选间隙对", len(out))
for dm,n1,n2 in out[:25]:
    print(f"  {dm*1000:5.1f}mm  {n1}  <->  {n2}")
