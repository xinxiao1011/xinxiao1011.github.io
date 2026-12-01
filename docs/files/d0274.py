import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
for n in ("工作台_台面03","工作台_工装66","工作台_工装84"):
    o=bpy.data.objects.get(n)
    if not o: print("### 无",n); continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    print(f"### {n} 面{len(o.data.polygons)} x{min(v.x for v in ws):.3f}~{max(v.x for v in ws):.3f} "
          f"y{min(v.y for v in ws):.3f}~{max(v.y for v in ws):.3f} z{min(v.z for v in ws):.3f}~{max(v.z for v in ws):.3f}")
