import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if not o.name.startswith("工作台_"): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    if max(d)<0.025: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:(r[1][1], r[1][0]))
print("### 大件数", len(rows))
for n,mn,mx,d in rows:
    print(f"  {n:18s} x{mn[0]:+.3f}~{mx[0]:+.3f} y{mn[1]:+.3f}~{mx[1]:+.3f} z{mn[2]:+.3f}~{mx[2]:+.3f}  {d[0]*1000:4.0f}x{d[1]*1000:4.0f}x{d[2]*1000:4.0f}")
