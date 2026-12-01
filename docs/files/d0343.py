# -*- coding: utf-8 -*-
"""把主体单网格按连通分量拆成独立对象，输出 blocks.blend + 索引 json。"""
import bpy, json, time
import numpy as np

SRC = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.blend"
IDX = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.json"

bpy.ops.wm.open_mainfile(filepath=SRC)
big = max([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: len(o.data.polygons))
me = big.data
nv, nf = len(me.vertices), len(me.polygons)
co = np.empty(nv * 3, dtype=np.float64); me.vertices.foreach_get("co", co); co = co.reshape(nv, 3)
loops = np.empty(nf * 3, dtype=np.int32); me.polygons.foreach_get("vertices", loops); loops = loops.reshape(nf, 3)

ea = np.concatenate([loops[:, 0], loops[:, 1], loops[:, 2]])
eb = np.concatenate([loops[:, 1], loops[:, 2], loops[:, 0]])
parent = np.arange(nv, dtype=np.int32)
for a, b in zip(ea.tolist(), eb.tolist()):
    while parent[a] != a:
        parent[a] = parent[parent[a]]; a = parent[a]
    while parent[b] != b:
        parent[b] = parent[parent[b]]; b = parent[b]
    if a != b:
        parent[a] = b
for i in range(nv):
    x = i
    while parent[x] != x:
        parent[x] = parent[parent[x]]; x = parent[x]
    parent[i] = x
flab = parent[loops[:, 0]]
labels, counts = np.unique(flab, return_counts=True)
order = np.argsort(-counts)

coll = bpy.data.collections.new("BLOCKS")
bpy.context.scene.collection.children.link(coll)
mat = bpy.data.materials.new("M_BLK"); mat.use_nodes = True
bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if bsdf:
    bsdf.inputs["Base Color"].default_value = (0.62, 0.64, 0.66, 1)
    bsdf.inputs["Roughness"].default_value = 0.5
mat.diffuse_color = (0.62, 0.64, 0.66, 1)

info = []
t0 = time.time()
for rank, oi in enumerate(order):
    lb = labels[oi]
    mask = flab == lb
    vids = np.unique(loops[mask])
    remap = np.full(nv, -1, dtype=np.int64)
    remap[vids] = np.arange(len(vids))
    faces = remap[loops[mask]]
    verts = co[vids]
    nm = bpy.data.meshes.new(f"blk{rank:03d}")
    nm.from_pydata(verts.tolist(), [], faces.tolist())
    nm.validate()
    ob = bpy.data.objects.new(f"BLK{rank:03d}", nm)
    nm.materials.append(mat)
    coll.objects.link(ob)
    c = verts
    info.append({"name": f"BLK{rank:03d}", "faces": int(mask.sum()), "verts": int(len(vids)),
                 "min": [round(float(c[:, i].min()), 4) for i in range(3)],
                 "max": [round(float(c[:, i].max()), 4) for i in range(3)],
                 "ctr": [round(float((c[:, i].min() + c[:, i].max()) / 2), 4) for i in range(3)]})

bpy.data.objects.remove(big, do_unlink=True)
print("### 拆出", len(info), "块，耗时 %.1fs" % (time.time() - t0))
json.dump(info, open(IDX, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for d in info[:12]:
    print("###", d["name"], d["faces"], d["min"], d["max"])
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("### 保存", OUT)
