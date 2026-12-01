import bpy, math
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")
best = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    c = (mn + mx) / 2
    if math.hypot(c.x - 0.4575, c.y + 0.992) < 0.22 and mn.z > 1.1 and mn.z < 1.4:
        best.append((mn.z, o.name, c, mx - mn))
best.sort()
for z0, n, c, d in best:
    print(f"  zmin={z0:.3f} {n:14s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f})")
print("=== 数量", len(best))
