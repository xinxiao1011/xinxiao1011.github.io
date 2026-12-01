import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
T=Vector((0.55,-1.00,1.12))
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if not o.name.startswith(("工作台_","补_")): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    d=[mx[i]-mn[i] for i in range(3)]
    c=Vector([(mn[i]+mx[i])/2 for i in range(3)])
    if (c-T).length > 0.30: continue
    if max(d) < 0.012: continue
    rows.append((o.name,mn,mx,d,(c-T).length))
rows.sort(key=lambda r: r[4])
print("### 基座上部 0.30m 内", len(rows))
for n,mn,mx,d,dist in rows:
    print(f"  {n:16s} x{mn[0]:+.3f}~{mx[0]:+.3f} y{mn[1]:+.3f}~{mx[1]:+.3f} z{mn[2]:+.3f}~{mx[2]:+.3f}  {d[0]*1000:4.0f}x{d[1]*1000:4.0f}x{d[2]*1000:4.0f}  d={dist*1000:.0f}mm")
