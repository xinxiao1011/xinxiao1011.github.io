"""逐帧检测：手臂（J2/J3/J5 组）与其余所有结构件的真实三角面干涉"""
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene


def group_members(name):
    e = bpy.data.objects.get(name)
    out = []

    def walk(o):
        for c in o.children:
            if c.type == 'MESH':
                out.append(c)
            walk(c)

    if e:
        walk(e)
    return out


arm = set(o.name for g in ('RIG_J2', 'RIG_J3', 'RIG_J5', 'RIG_J4', 'RIG_J6') for o in group_members(g))
stat = [o for o in bpy.data.objects if o.type == 'MESH' and o.name not in arm
        and not o.name.startswith('关节_')]
print(f"=== 手臂件 {len(arm)} / 静态件 {len(stat)}")


def world_bvh(o):
    mw = o.matrix_world
    vs = [mw @ v.co for v in o.data.vertices]
    ps = [tuple(p.vertices) for p in o.data.polygons]
    return BVHTree.FromPolygons([tuple(v) for v in vs], ps, all_triangles=False)


def bbox_world(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx


bad = {}
for f in (1, 48, 60, 96, 118, 146, 176):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    arm_objs = [bpy.data.objects[n] for n in arm]
    abox = {}
    for o in arm_objs:
        abox[o.name] = bbox_world(o)
    arm_bvh = {o.name: world_bvh(o) for o in arm_objs}
    amin = Vector((min(b[0].x for b in abox.values()), min(b[0].y for b in abox.values()),
                   min(b[0].z for b in abox.values())))
    amax = Vector((max(b[1].x for b in abox.values()), max(b[1].y for b in abox.values()),
                   max(b[1].z for b in abox.values())))
    hits = []
    for s in stat:
        mn, mx = bbox_world(s)
        if mx.x < amin.x - 0.01 or mn.x > amax.x + 0.01:
            continue
        if mx.y < amin.y - 0.01 or mn.y > amax.y + 0.01:
            continue
        if mx.z < amin.z - 0.01 or mn.z > amax.z + 0.01:
            continue
        sb = None
        for an, aobj in ((n, bpy.data.objects[n]) for n in arm):
            b = abox[an]
            if mx.x < b[0].x or mn.x > b[1].x or mx.y < b[0].y or mn.y > b[1].y \
               or mx.z < b[0].z or mn.z > b[1].z:
                continue
            if sb is None:
                sb = world_bvh(s)
            n_tr = len(arm_bvh[an].overlap(sb))
            if n_tr > 4:
                hits.append((n_tr, an, s.name))
    hits.sort(reverse=True)
    print(f"--- f{f}: {len(hits)} 处干涉")
    for n_tr, a, s in hits[:8]:
        print(f"      {a:16s} <-> {s:22s} 三角面 {n_tr}")
        bad[(a, s)] = bad.get((a, s), 0) + 1

print("=== 反复出现的干涉对：")
for (a, s), c in sorted(bad.items(), key=lambda kv: -kv[1])[:10]:
    print(f"   {a:16s} <-> {s:22s}  {c} 帧")
