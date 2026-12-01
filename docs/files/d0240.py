import bpy
from mathutils import Vector
from collections import Counter

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

objs = [o for o in bpy.data.objects if o.type == 'MESH']
print("=== 网格总数:", len(objs))

# 1) 层级结构检查
par = Counter()
roots = []
for o in objs:
    if o.parent:
        par[o.parent.name] += 1
    else:
        roots.append(o.name)
print("=== 有父级的对象:", sum(par.values()), "| 父级去重:", len(par))
for p, c in par.most_common(8):
    print(f"   父 {p} -> {c} 个子级")
print("=== 顶层对象数:", len(roots))
print("   前 12 个:", roots[:12])

# 2) 命名规律
import re
pat = Counter()
for o in objs:
    base = re.sub(r'[.\-_]?\d+$', '', o.name)
    pat[base] += 1
print("=== 命名族（前 15）:")
for b, c in pat.most_common(15):
    print(f"   {b!r}: {c}")

# 3) 机械臂区域：距基座 (0.68,-0.39) 水平距离 + 高度
base = Vector((0.68, -0.39, 0.90))
print("=== 机械臂候选件（水平距基座<0.62 且 z>0.88）")
rows = []
for o in objs:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    c = (mn + mx) / 2
    d = ((c.x - base.x) ** 2 + (c.y - base.y) ** 2) ** 0.5
    if d < 0.62 and mx.z > 0.88:
        rows.append((mn.z, o.name, mn, mx, d))
rows.sort()
for z, name, mn, mx, d in rows:
    print(f"  {name:16s} z={mn.z:.3f}~{mx.z:.3f}  xy=({mn.x:.2f}..{mx.x:.2f},{mn.y:.2f}..{mx.y:.2f}) d={d:.2f} faces={len(bpy.data.objects[name].data.polygons)}")
print("=== 臂件数:", len(rows))
