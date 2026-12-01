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
    if max(d)<0.012: continue
    # 机器人底座周围 0.5m 内
    if mn[0]>0.62 or mx[0]<0.10: continue
    if mn[1]>-0.90 or mx[1]<-1.75: continue
    if mx[2]<0.75 or mn[2]>1.40: continue
    rows.append((o.name,mn,mx,d))
rows.sort(key=lambda r:(r[1][0], r[1][1]))
print("### 底座周边", len(rows))
for n,mn,mx,d in rows:
    print(f"  {n:16s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:.0f}x{d[1]*1000:.0f}x{d[2]*1000:.0f}")
