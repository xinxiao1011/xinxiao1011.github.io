import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend")
sc=bpy.context.scene
for fr in (1,48,120):
    sc.frame_set(fr); bpy.context.view_layer.update()
    print(f"### frame {fr}")
    for n in ('BLK019','补_夹爪_法兰','补_夹爪_蓝色本体','补_夹爪_指1','补_夹爪_爪头1'):
        o=bpy.data.objects.get(n)
        if not o: continue
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
        print(f"   {n:16s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}")
    j6=bpy.data.objects['RIG_J6']
    print("   RIG_J6", [round(v,3) for v in j6.matrix_world.translation])
