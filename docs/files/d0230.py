import bpy
from mathutils import Vector

ANIM = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
ORIG = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
P2 = Vector((0.4600, -1.0295, 1.7225))   # J3 肘
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
sc.frame_set(1)
bpy.context.view_layer.update()

print("===== 动画版 第1帧：肘部半径 0.30m 内的零件")
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if not o.name.startswith("补_"):
        par = o.parent.name if o.parent and o.parent.name.startswith("RIG_") else "无骨架"
    else:
        par = "补件"
    ws = [o.matrix_world @ Vector(b) for b in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    c = (mn + mx) / 2
    d = (c - P2).length
    if d < 0.30:
        rows.append((d, o.name, par, mn, mx, len(o.data.polygons)))
rows.sort()
for d, n, par, mn, mx, p in rows:
    print(f"  {d:.3f} {n:14s} {par:10s} z {mn.z:.3f}~{mx.z:.3f} "
          f"d=({mx.x-mn.x:.3f},{mx.y-mn.y:.3f},{mx.z-mn.z:.3f}) 面{p}")
print(f"  合计 {len(rows)} 件")

# 原件同区域（静态姿态）
bpy.ops.wm.open_mainfile(filepath=ORIG)
P2o = Vector((0.4600, -1.0295, 1.7225))
print("===== 原件：肘部半径 0.30m 内的零件")
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    ws = [o.matrix_world @ Vector(b) for b in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    c = (mn + mx) / 2
    d = (c - P2o).length
    if d < 0.30:
        rows.append((d, o.name, mn, mx, len(o.data.polygons)))
rows.sort()
for d, n, mn, mx, p in rows:
    print(f"  {d:.3f} {n:14s} z {mn.z:.3f}~{mx.z:.3f} "
          f"d=({mx.x-mn.x:.3f},{mx.y-mn.y:.3f},{mx.z-mn.z:.3f}) 面{p}")
print(f"  合计 {len(rows)} 件")
