# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
T=Vector((0.55,-1.05,0.95))
print("### 底座附近 0.45m 内")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    c=Vector([(mn[i]+mx[i])/2 for i in range(3)])
    if (c-T).length > 0.45: continue
    if max(d) < 0.06: continue
    p=o.parent.name if o.parent else '-'
    rows.append((o.name,p,mn,mx,d))
rows.sort(key=lambda r:(r[2][2]))
for n,p,mn,mx,d in rows:
    print(f"  {n:20s} 父={p:12s} x{mn[0]:+.3f}~{mx[0]:+.3f} y{mn[1]:+.3f}~{mx[1]:+.3f} z{mn[2]:+.3f}~{mx[2]:+.3f}  {d[0]*1000:4.0f}x{d[1]*1000:4.0f}x{d[2]*1000:4.0f}")
