import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend")
groups = {}
for o in bpy.data.objects:
    if o.type == 'EMPTY' and o.name.startswith("RIG_"):
        for c in o.children:
            if c.type == 'MESH' and not c.name.startswith("补_"):
                groups.setdefault(o.name, []).append(c)

for g in sorted(groups):
    # 只看底部区域（z < 1.35）的件，按 z 排序
    rows = []
    for c in groups[g]:
        ws = [c.matrix_world @ Vector(b) for b in c.bound_box]
        mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
        mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
        if mn.z < 1.36 and mx.z > 1.02:
            rows.append((mn, mx, c.name, len(c.data.polygons)))
    rows.sort(key=lambda r: r[0].z)
    print(f"===== {g}  ({len(groups[g])} 件, 底部区 {len(rows)})")
    for mn, mx, n, p in rows[:14]:
        print(f"  {n:14s} z {mn.z:.3f}~{mx.z:.3f}  d=({mx.x-mn.x:.3f},{mx.y-mn.y:.3f})  "
              f"c=({(mn.x+mx.x)/2:.3f},{(mn.y+mx.y)/2:.3f})  面{p}")
