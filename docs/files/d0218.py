# -*- coding: utf-8 -*-
import bpy, json
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if o.name.startswith(("补_夹爪","补_三色灯","补_夹爪")): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    # 只看机器人底座左侧、台面以上 1.4 以内
    if mx[0]>0.75 or mn[2]>1.45: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:(-r[2][1], r[1][0]))
print("### 候选件", len(rows))
for n,mn,mx,d in rows:
    if max(d)<0.012: continue   # 跳过螺钉级
    print(f"  {n:16s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  尺寸 {d[0]*1000:.0f}x{d[1]*1000:.0f}x{d[2]*1000:.0f}")
