import bpy, os, json
from mathutils import Vector
from mathutils.bvhtree import BVHTree

BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"

bpy.ops.wm.open_mainfile(filepath=BLEND)
deps = bpy.context.evaluated_depsgraph_get()
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

items = []
for o in meshes:
    ev = o.evaluated_get(deps)
    me = ev.to_mesh()
    if not me.vertices:
        ev.to_mesh_clear(); continue
    mw = o.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    bvh = BVHTree.FromPolygons(verts, polys, all_triangles=False, epsilon=0.0)
    mn = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    mx = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    items.append(dict(name=o.name, bvh=bvh, min=mn, max=mx, ntri=len(polys),
                      vol=max((mx.x-mn.x), 0) * max((mx.y-mn.y), 0) * max((mx.z-mn.z), 0)))
    ev.to_mesh_clear()

print("=== ANALYZED:", len(items))

def box_intersect(a, b):
    eps = 0.0005
    for i in range(3):
        if a['max'][i] <= b['min'][i] + eps or b['max'][i] <= a['min'][i] + eps:
            return False
    return True

def overlap_dim(a, b):
    return [min(a['max'][i], b['max'][i]) - max(a['min'][i], b['min'][i]) for i in range(3)]

results = []
n = len(items)
for i in range(n):
    for j in range(i + 1, n):
        a, b = items[i], items[j]
        if not box_intersect(a, b):
            continue
        ov = overlap_dim(a, b)
        ov_vol = ov[0] * ov[1] * ov[2]
        small_vol = min(a['vol'], b['vol']) or 1e-9
        ratio = ov_vol / small_vol
        if ratio < 0.02:
            continue
        pairs = a['bvh'].overlap(b['bvh'])
        if len(pairs) < 3:
            continue
        results.append(dict(a=a['name'], b=b['name'], tris=len(pairs),
                            ratio=round(ratio, 3),
                            ov=[round(v, 4) for v in ov],
                            volA=round(a['vol'], 5), volB=round(b['vol'], 5),
                            minA=[round(v,3) for v in a['min']], maxA=[round(v,3) for v in a['max']],
                            minB=[round(v,3) for v in b['min']], maxB=[round(v,3) for v in b['max']]))

results.sort(key=lambda r: (-r['ratio'], -r['tris']))
print("=== INTERFERENCE PAIRS:", len(results))
for r in results[:35]:
    print(f"{r['a']} <-> {r['b']}  bboxOverlapRatio={r['ratio']}  triHits={r['tris']}  ov={r['ov']}")

with open(os.path.join(OUT, "interference.json"), "w", encoding="utf-8") as f:
    json.dump(results, f, ensure_ascii=False, indent=1)

# 表面对齐检查：桌面高度取出现次数最多的顶面高度
zs = sorted(round(it['max'][2], 3) for it in items)
print("=== Z MAX 分布（前20）:", zs[:20])
print("=== Z MIN 分布（前20）:", sorted(round(it['min'][2], 3) for it in items)[:20])
