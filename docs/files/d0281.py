# -*- coding: utf-8 -*-
"""找“应该对接但有空隙”的零件对：8~40mm 间隙 + 两个件都不大（<200mm）。"""
import bpy, numpy as np
from mathutils import Vector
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
    vs = np.array([(M @ v.co)[:] for v in me.vertices])
    mn = vs.min(0); mx = vs.max(0); d = mx - mn
    if max(d) < 0.015 or max(d) > 0.20: oe.to_mesh_clear(); continue
    items.append((o.name, mn, mx, d, vs[::max(1, len(vs)//900)]))
    oe.to_mesh_clear()
print("### 候选小件", len(items))
def bgap(a1,b1,a2,b2):
    g=0.0
    for i in range(3): g += max(0.0, max(a1[i]-b2[i], a2[i]-b1[i]))**2
    return g**0.5
out=[]
for i in range(len(items)):
    n1,a1,b1,d1,v1 = items[i]
    for j in range(i+1,len(items)):
        n2,a2,b2,d2,v2 = items[j]
        if bgap(a1,b1,a2,b2) > 0.45: continue
        dm = np.sqrt(((v1[:,None,:]-v2[None,:,:])**2).sum(-1)).min()
        if 0.008 < dm < 0.040:
            # 要求两件在另外两个轴上有较大重叠（像对接面）
            ov = [min(b1[k],b2[k])-max(a1[k],a2[k]) for k in range(3)]
            out.append((dm,n1,n2,a1,b1,d1,a2,b2,d2,ov))
out.sort(key=lambda r:r[0])
print("### 对接候选", len(out))
for r in out[:14]:
    dm,n1,n2,a1,b1,d1,a2,b2,d2,ov = r
    print(f"  {dm*1000:5.1f}mm {n1}({d1[0]*1000:.0f}x{d1[1]*1000:.0f}x{d1[2]*1000:.0f} @x{a1[0]:.2f},y{a1[1]:.2f},z{a1[2]:.2f})")
    print(f"          {n2}({d2[0]*1000:.0f}x{d2[1]*1000:.0f}x{d2[2]*1000:.0f} @x{a2[0]:.2f},y{a2[1]:.2f},z{a2[2]:.2f})")
