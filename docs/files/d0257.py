import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend")
for o in sorted(bpy.data.objects, key=lambda x: x.name):
    if o.type!='MESH' or not o.name.startswith("补_"): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    print(f"  {o.name:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}")
print("### 动画/场景", bpy.context.scene.frame_start, bpy.context.scene.frame_end)
