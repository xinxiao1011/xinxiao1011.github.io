import bpy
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

for g in ('RIG_J3', 'RIG_J5', 'RIG_J4', 'RIG_J6'):
    e = bpy.data.objects.get(g)
    if not e:
        continue
    print(f"===== {g}  local=({e.location.x:.3f},{e.location.y:.3f},{e.location.z:.3f})")
    for ch in e.children:
        if ch.type != 'MESH':
            continue
        mn, mx = bbox(ch)
        c = (mn + mx) / 2
        d = mx - mn
        mats = ",".join(m.name for m in ch.data.materials) if ch.data.materials else "-"
        print(f"  {ch.name:22s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) mat={mats}")
