import bpy, sys
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
bpy.context.view_layer.update()

def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx

print("=== 原始文件对象数", len([o for o in bpy.data.objects if o.type == 'MESH']))
for nm in ('GZTJXB.132', 'GZTJXB.173', 'GZTJXB.151', 'GZTJXB.147', 'GZTJXB.126'):
    o = bpy.data.objects.get(nm)
    if not o:
        print(f"  {nm}: 不存在")
        continue
    mn, mx = bbox(o)
    c = (mn + mx) / 2
    d = mx - mn
    mats = ",".join(m.name for m in o.data.materials) if o.data.materials else "-"
    print(f"  {nm:14s} parent={o.parent.name if o.parent else '-':16s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) verts={len(o.data.vertices)} mat={mats}")
