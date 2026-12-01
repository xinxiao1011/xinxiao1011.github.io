# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
print("### 长条件（任一维>250mm）")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    if max(d) < 0.25: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:-(r[3][1]))
for n,mn,mx,d in rows:
    print(f"  {n:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:5.0f}x{d[1]*1000:5.0f}x{d[2]*1000:5.0f}")

print("### 立方块（三维都20~80mm）在 z>0.80")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    if not (0.020 < d[0] < 0.085 and 0.020 < d[1] < 0.085 and 0.020 < d[2] < 0.085): continue
    if mn[2] < 0.80: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:(r[1][1]))
for n,mn,mx,d in rows:
    print(f"  {n:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:4.0f}x{d[1]*1000:4.0f}x{d[2]*1000:4.0f}")
