# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if o.name.startswith(("补_","机械臂_","关节_")): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    c=Vector([(mn[i]+mx[i])/2 for i in range(3)])
    # 传送带区域：y -1.35~-0.95, z 0.80~1.10, x 0.55~1.20
    if not (0.50 < c[0] < 1.25 and -1.45 < c[1] < -0.90 and 0.78 < c[2] < 1.15): continue
    rows.append((o.name,mn,mx,d,''))
rows.sort(key=lambda r:(-r[3][2], r[1][1]))
print("### 传送带区域", len(rows))
for n,mn,mx,d,_ in rows:
    print(f"  {n:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:5.0f}x{d[1]*1000:5.0f}x{d[2]*1000:5.0f}")
