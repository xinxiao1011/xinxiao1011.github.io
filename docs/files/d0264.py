import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend")
print("### 高瘦/长杆件（z 跨度>0.45 或长径比大）")
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    dz=mx[2]-mn[2]; dx=mx[0]-mn[0]; dy=mx[1]-mn[1]
    if dz>0.45 and dx<0.30 and dy<0.30:
        print(f"  {o.name:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f} dz={dz:.2f}")
