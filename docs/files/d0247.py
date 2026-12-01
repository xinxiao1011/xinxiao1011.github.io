import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=ANIM)
print("### 未挂到骨架上的网格（可能是漏件）")
n = 0
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if o.name.startswith(("补_", "工件_")):
        continue
    if o.parent is None:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        zmax = max(v.z for v in bb)
        if zmax > 1.10:
            n += 1
            print("   ", o.name, "z", round(min(v.z for v in bb), 3), round(zmax, 3),
                  "y", round(min(v.y for v in bb), 3), round(max(v.y for v in bb), 3))
print("### 计数", n)
print("### 骨架直属件数")
for g in ('RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6'):
    e = bpy.data.objects.get(g)
    print("   ", g, len([c for c in e.children if c.type == 'MESH']) if e else None)
