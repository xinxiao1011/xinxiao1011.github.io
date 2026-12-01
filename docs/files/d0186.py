import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=ANIM)
print("### 后右角 x>0.95, y>-0.45 的竖直件 (z_top>0.95)")
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    xs = [v.x for v in bb]; ys = [v.y for v in bb]; zs = [v.z for v in bb]
    cx = (min(xs)+max(xs))/2; cy = (min(ys)+max(ys))/2
    if cx > 0.95 and cy > -0.45 and max(zs) > 0.95:
        print("  ", o.name, "x", round(min(xs),3), round(max(xs),3),
              "y", round(min(ys),3), round(max(ys),3),
              "z", round(min(zs),3), round(max(zs),3))
