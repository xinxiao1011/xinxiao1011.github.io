import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.frame_set(1); bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith("补_夹爪"):
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
        print(f"  {o.name:20s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}")
j6=bpy.data.objects['RIG_J6']
print("  J6", [round(v,3) for v in j6.matrix_world.translation])
print("  J6 rot", [round(v,3) for v in j6.matrix_world.to_euler()])
