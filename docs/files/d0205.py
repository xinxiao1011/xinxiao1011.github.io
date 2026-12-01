# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
print("### 所有 机械臂_ / 关节_ / 补_ 网格清单")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if not (o.name.startswith('机械臂_') or o.name.startswith('关节_') or o.name.startswith('补_')):
        continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    rows.append((o.name,mn,mx,d, (mn[2]+mx[2])/2))
rows.sort(key=lambda r:r[4])
for n,mn,mx,d,cz in rows:
    if max(d) < 0.05: continue
    print(f"  {n:20s} x{mn[0]:+.3f}~{mx[0]:+.3f} y{mn[1]:+.3f}~{mx[1]:+.3f} z{mn[2]:+.3f}~{mx[2]:+.3f}  {d[0]*1000:4.0f}x{d[1]*1000:4.0f}x{d[2]*1000:4.0f}")
