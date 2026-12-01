import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")


def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx


orig, props = [], []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    mn, mx = bbox(o)
    d = mx - mn
    rec = (o.name, mn, mx, d)
    (props if o.name.startswith("补_") else orig).append(rec)

# 台面板/框架这类超大件单独处理，不当成障碍
def huge(d):
    return d.x * d.y > 0.35 or d.x > 1.2 or d.y > 1.2


obstacles = [r for r in orig if not huge(r[3])]
print("=== 补件", len(props), "| 原件", len(orig), "| 障碍件", len(obstacles))

TOL = 0.004
bad = []
for name, mn, mx, d in props:
    hits = []
    for on, omn, omx, od in obstacles:
        ov = [min(mx[i], omx[i]) - max(mn[i], omn[i]) for i in range(3)]
        if all(ov[i] > TOL for i in range(3)):
            depth = min(ov)
            hits.append((depth, on, ov))
    if hits:
        hits.sort(reverse=True)
        bad.append((name, hits))

print("=== 有互穿的补件:", len(bad))
for name, hits in bad:
    top = hits[0]
    print(f"  {name:22s} 与 {len(hits)} 件重叠，最深 {top[0]*1000:.0f}mm -> {top[1]}  ov=({top[2][0]*1000:.0f},{top[2][1]*1000:.0f},{top[2][2]*1000:.0f})mm")

# 补件之间的互相重叠
print("=== 补件之间重叠")
pb = []
for i in range(len(props)):
    for j in range(i + 1, len(props)):
        n1, mn1, mx1, d1 = props[i]
        n2, mn2, mx2, d2 = props[j]
        ov = [min(mx1[k], mx2[k]) - max(mn1[k], mn2[k]) for k in range(3)]
        if all(ov[k] > TOL for k in range(3)):
            pb.append((min(ov), n1, n2))
for dep, a, b in sorted(pb, reverse=True)[:15]:
    print(f"  {a:20s} <-> {b:20s} {dep*1000:.0f}mm")
print("=== 补件互穿对数:", len(pb))

# 悬空检测：z 底部高于台面但四周无支撑
print("=== 底部悬空（z_min 比台面高 5mm 以上且不在其他件上方）")
for name, mn, mx, d in props:
    if mn.z > 0.881 + 0.005:
        sup = [r[0] for r in props + obstacles
               if r[0] != name and abs(r[2].z - mn.z) < 0.02
               and r[1].x < mx.x and r[2].x > mn.x and r[1].y < mx.y and r[2].y > mn.y]
        if not sup:
            print(f"  {name:22s} zmin={mn.z:.3f} 无支撑")
