import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
def box(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return ([min(v[i] for v in ws) for i in range(3)],[max(v[i] for v in ws) for i in range(3)])
print("### 0.78<zmin<1.05 的长条件")
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if o.name.startswith(("补_","机械臂_","关节_")): continue
    mn,mx=box(o); d=[mx[i]-mn[i] for i in range(3)]
    if not (0.78 < mn[2] < 1.05): continue
    if max(d) < 0.25: continue
    print(f"  {o.name:16s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  {d[0]*1000:.0f}x{d[1]*1000:.0f}x{d[2]*1000:.0f}")
