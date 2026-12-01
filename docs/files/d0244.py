import bpy
from mathutils import Vector

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=ANIM)
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()

rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    ws = [o.matrix_world @ Vector(b) for b in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    c = (mn + mx) / 2
    d = mx - mn
    if max(d.x, d.y) > 0.11 and c.z > 0.86 and c.z < 1.45 and not o.name.startswith("GZTJXB"):
        rows.append((c.y, c.x, o.name, d, mn.z, mx.z))
rows.sort()
print("=== 台面大件（按 y 从前到后）")
for y, x, n, d, z0, z1 in rows:
    print(f"  y={y:6.3f} x={x:6.3f}  {n:26s} d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) z {z0:.3f}~{z1:.3f}")
print(f"  共 {len(rows)} 件")
