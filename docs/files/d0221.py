import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")
objs = [o for o in bpy.data.objects if o.type == 'MESH']

def bb(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx

base = Vector((0.68, -0.39, 0.90))
print("=== 机械臂区域部件（距基座中心 0.75m 内，z>0.90）===")
arm = []
for o in objs:
    mn, mx = bb(o)
    c = (mn + mx) / 2
    d = ((c.x - base.x) ** 2 + (c.y - base.y) ** 2) ** 0.5
    if d < 0.75 and mx.z > 0.90 and mn.z > 0.85:
        arm.append((c.z, o.name, mn, mx, d))
arm.sort(reverse=True)
for z, name, mn, mx, d in arm:
    print(f"{name:14s} z={mn.z:.2f}~{mx.z:.2f} xy=({mn.x:.2f}..{mx.x:.2f}, {mn.y:.2f}..{mx.y:.2f}) 距基座={d:.2f} faces={len(bpy.data.objects[name].data.polygons)}")
print("=== 机械臂部件数:", len(arm))

print("=== z=0.87~0.95 的台面/桌板（含支腿的工作台）===")
for o in objs:
    mn, mx = bb(o)
    d = mx - mn
    if 0.85 < mn.z < 0.95 and 0.15 < d.x < 0.9 and 0.1 < d.y < 0.9 and d.z < 0.08:
        print(f"{name if (name:=o.name) else '':14s} plate x={mn.x:.2f}~{mx.x:.2f} y={mn.y:.2f}~{mx.y:.2f} z={mn.z:.3f} faces={len(o.data.polygons)}")
