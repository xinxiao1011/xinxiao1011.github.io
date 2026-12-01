import bpy, math
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
o = bpy.data.objects['GZTJXB.126']
print("=== drum verts", len(o.data.vertices), "loc", tuple(round(v,3) for v in o.location))
# 世界坐标高度分布
zs = {}
for v in o.data.vertices:
    w = o.matrix_world @ v.co
    r = math.hypot(w.x - 0.4575, w.y + 0.992)
    k = round(w.z, 3)
    if k not in zs:
        zs[k] = [0, 0.0]
    zs[k][0] += 1
    zs[k][1] = max(zs[k][1], r)
for k in sorted(zs)[-10:]:
    print(f"  z={k:.3f} 顶点={zs[k][0]:4d} maxR={zs[k][1]:.4f}")
print("--- 顶部附近 r 分布")
for k in sorted(zs):
    if k > 1.09:
        print(f"  z={k:.3f} maxR={zs[k][1]:.4f} n={zs[k][0]}")
