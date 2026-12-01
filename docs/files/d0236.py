import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

print("=== 竖直立柱（z 高 > 1.0m，截面 < 0.10m）")
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "安全光幕", "光幕夹")):
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    d = mx - mn
    if d.z > 1.0 and d.x < 0.10 and d.y < 0.10:
        c = (mn + mx) / 2
        print(f"  {o.name:14s} x={c.x:.3f} y={c.y:.3f} z={mn.z:.2f}~{mx.z:.2f} dim=({d.x:.3f},{d.y:.3f},{d.z:.3f})")

print("=== 水平长梁（单边 > 1.0m，另一边 < 0.12m，z > 0.9）")
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "安全光幕", "光幕夹")):
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    d = mx - mn
    if mn.z > 0.9 and ((d.x > 1.0 and d.y < 0.12) or (d.y > 1.0 and d.x < 0.12)):
        c = (mn + mx) / 2
        print(f"  {o.name:14s} x={mn.x:.2f}~{mx.x:.2f} y={mn.y:.2f}~{mx.y:.2f} z={mn.z:.2f}~{mx.z:.2f}")
