# -*- coding: utf-8 -*-
"""在机器人前方工装区找“面贴面但没接触”的零件对（0.5~14mm），要求两件面对面且投影重叠。"""
import bpy, numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
dg = bpy.context.evaluated_depsgraph_get()
items = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    if not o.name.startswith("工作台_"): continue
    if o.name == '工作台_台面03': continue
    oe = o.evaluated_get(dg); me = oe.to_mesh()
    if len(me.vertices) == 0: oe.to_mesh_clear(); continue
    M = oe.matrix_world
    vs = np.array([(M @ v.co)[:] for v in me.vertices])
    mn = vs.min(0); mx = vs.max(0); d = mx - mn
    c = (mn + mx) / 2
    oe.to_mesh_clear()
    # 只看机器人前方工装区
    if not (0.15 < c[0] < 1.15 and -2.05 < c[1] < -0.85 and 0.85 < c[2] < 1.60): continue
    if max(d) < 0.02 or max(d) > 0.30: continue
    items.append((o.name, mn, mx, d, vs[::max(1, len(vs)//1200)]))
print("### 区内零件", len(items))
def bgap(a1,b1,a2,b2):
    g = 0.0
    for i in range(3): g += max(0.0, max(a1[i]-b2[i], a2[i]-b1[i]))**2
    return g**0.5
out = []
for i in range(len(items)):
    n1,a1,b1,d1,v1 = items[i]
    for j in range(i+1, len(items)):
        n2,a2,b2,d2,v2 = items[j]
        if bgap(a1,b1,a2,b2) > 0.30: continue
        dm = float(np.sqrt(((v1[:,None,:]-v2[None,:,:])**2).sum(-1)).min())
        if not (0.0005 < dm < 0.014): continue
        ov = [min(b1[k],b2[k]) - max(a1[k],a2[k]) for k in range(3)]
        # 至少一个轴上“贴面”（间隙轴），另两轴重叠 >= 12mm
        ov_sorted = sorted(ov)
        if ov_sorted[1] < 0.012: continue
        out.append((dm, n1, n2, a1, b1, d1, a2, b2, d2, ov))
out.sort(key=lambda r: r[0])
print("### 候选", len(out))
for dm,n1,n2,a1,b1,d1,a2,b2,d2,ov in out[:20]:
    print(f"  {dm*1000:5.1f}mm  {n1} [{d1[0]*1000:.0f}x{d1[1]*1000:.0f}x{d1[2]*1000:.0f}] @({a1[0]:.3f},{a1[1]:.3f},{a1[2]:.3f})")
    print(f"           {n2} [{d2[0]*1000:.0f}x{d2[1]*1000:.0f}x{d2[2]*1000:.0f}] @({a2[0]:.3f},{a2[1]:.3f},{a2[2]:.3f})  overlap x{ov[0]*1000:.0f} y{ov[1]*1000:.0f} z{ov[2]*1000:.0f}")
