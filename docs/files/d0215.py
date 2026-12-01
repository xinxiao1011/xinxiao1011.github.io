import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type=='MESH' and (o.name.startswith("工件") or "工件" in o.name):
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
        print(f"### {o.name} x{mn[0]:.4f}~{mx[0]:.4f} y{mn[1]:.4f}~{mx[1]:.4f} z{mn[2]:.4f}~{mx[2]:.4f} scale{tuple(round(v,3) for v in o.scale)}")
