import bpy, sys
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()

def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx

rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    mn, mx = bbox(o)
    c = (mn + mx) / 2
    d = mx - mn
    rows.append((o.name, c, d, mn, mx))
rows.sort(key=lambda r: r[0])
mode = sys.argv[-1] if len(sys.argv) > 1 else 'all'
print("=== 对象总数", len(rows))
for n, c, d, mn, mx in rows:
    print(f"{n:34s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) zmn={mn.z:.3f}")
