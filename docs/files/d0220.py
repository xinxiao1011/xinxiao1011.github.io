import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
def box(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return ([min(v[i] for v in ws) for i in range(3)],[max(v[i] for v in ws) for i in range(3)])
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    mn,mx=box(o); d=[mx[i]-mn[i] for i in range(3)]
    if mx[0]<0.42 or mn[0]>0.90: continue
    if mx[1]<-0.55 or mn[1]>-1.65: continue
    if mx[2]<0.80 or mn[2]>1.25: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:(-r[2][2], r[1][0]))
print("### 右侧区域", len(rows))
for n,mn,mx,d in rows:
    print(f"  {n:16s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:.0f}x{d[1]*1000:.0f}x{d[2]*1000:.0f}")
