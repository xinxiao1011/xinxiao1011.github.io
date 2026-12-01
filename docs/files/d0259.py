import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=ANIM)
print("### 区域 x 0.85~1.16, y -0.62~-0.30, z>0.88")
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    xs = [v.x for v in bb]; ys = [v.y for v in bb]; zs = [v.z for v in bb]
    cx = (min(xs)+max(xs))/2; cy = (min(ys)+max(ys))/2
    if 0.82 < cx < 1.16 and -0.66 < cy < -0.28 and max(zs) > 0.885:
        print("  ", o.name, "x", round(min(xs),3), round(max(xs),3),
              "y", round(min(ys),3), round(max(ys),3),
              "z", round(min(zs),3), round(max(zs),3),
              "mat", o.data.materials[0].name if o.data.materials else "-")
