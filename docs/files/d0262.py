import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

rows = []
for o in bpy.data.objects:
    if o.type != 'MESH' or not o.name.startswith("GZTJXB"):
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    d = mx - mn
    faces = len(o.data.polygons)
    # 只关心抬起在台面之上的、有一定体量的件
    if mx.z > 1.10 and faces > 30 and max(d.x, d.y, d.z) > 0.02:
        c = (mn + mx) / 2
        rows.append((mx.z, o.name, c, d, faces))

rows.sort(reverse=True)
print("=== 台面之上 z_max>1.10 的件（按最高点降序）")
for zmax, name, c, d, faces in rows:
    print(f"{name:14s} zmax={zmax:.3f} c=({c.x:.3f},{c.y:.3f},{c.z:.3f}) dim=({d.x:.3f},{d.y:.3f},{d.z:.3f}) f={faces}")
print("=== 共", len(rows), "件")

# 按 xy 聚类：看哪些件柱状堆叠在同一位置（即机械臂链）
print("=== 高件（zmax>1.45）按 xy 分组")
hi = [r for r in rows if r[0] > 1.45]
hi.sort(key=lambda r: (round(r[2].x, 1), round(r[2].y, 1)))
for zmax, name, c, d, faces in hi:
    print(f"{name:14s} c=({c.x:.2f},{c.y:.2f},{c.z:.2f}) zmax={zmax:.2f} dim=({d.x:.2f},{d.y:.2f},{d.z:.2f}) f={faces}")
print("=== 高件数:", len(hi))
