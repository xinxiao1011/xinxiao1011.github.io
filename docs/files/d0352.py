# -*- coding: utf-8 -*-
"""装配体4（整机单件 STL）导入 + 连通分量拆件。

坐标：SW 导出 Y-up / mm  ->  Blender Z-up / m，映射 (x, y, z) = (X, -Z, Y) * 0.001
输出：models/stl4_scene.blend（单件）、models/stl4_blocks.blend + stl4_blocks.json（分件）
"""
import bpy, os, json, time
import numpy as np
from mathutils import Matrix, Vector

SRC = r"D:/WorkBuddy/芯片/工作台机械臂装配体4.STL"
P_SCENE = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_scene.blend"
P_BLOCK = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend"
P_IDX = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.json"

M = Matrix(((0.001, 0, 0, 0),
            (0, 0, -0.001, 0),
            (0, 0.001, 0, 0),
            (0, 0, 0, 1)))

# ---------------- 1. 导入 ----------------
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'
t0 = time.time()
bpy.ops.wm.stl_import(filepath=SRC, global_scale=1.0, use_scene_unit=False,
                      forward_axis='Y', up_axis='Z')
obs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
big = max(obs, key=lambda o: len(o.data.polygons))
big.name = "ASSY4"
big.matrix_world = M @ big.matrix_world
bpy.context.view_layer.objects.active = big
big.select_set(True)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
big.select_set(False)
me = big.data
mn = [min(v.co[i] for v in me.vertices) for i in range(3)]
mx = [max(v.co[i] for v in me.vertices) for i in range(3)]
print("### 导入 %.1fs  面 %d  顶点 %d" % (time.time() - t0, len(me.polygons), len(me.vertices)))
print("### 场景包围盒", [round(v, 4) for v in mn], "->", [round(v, 4) for v in mx])
bpy.ops.wm.save_as_mainfile(filepath=P_SCENE)
print("### 保存", P_SCENE)

# ---------------- 2. 连通分量 ----------------
nv, nf = len(me.vertices), len(me.polygons)
co = np.empty(nv * 3, dtype=np.float64)
me.vertices.foreach_get("co", co)
co = co.reshape(nv, 3)
lp = np.empty(nf * 3, dtype=np.int32)
me.polygons.foreach_get("vertices", lp)
lp = lp.reshape(nf, 3)

ea = np.concatenate([lp[:, 0], lp[:, 1], lp[:, 2]]).tolist()
eb = np.concatenate([lp[:, 1], lp[:, 2], lp[:, 0]]).tolist()
parent = list(range(nv))


def find(x):
    while parent[x] != x:
        parent[x] = parent[parent[x]]
        x = parent[x]
    return x


t1 = time.time()
for a, b in zip(ea, eb):
    ra, rb = find(a), find(b)
    if ra != rb:
        parent[ra] = rb
flab = np.array([find(int(v)) for v in lp[:, 0]])
print("### 并查集 %.1fs" % (time.time() - t1))

labels, counts = np.unique(flab, return_counts=True)
order = np.argsort(-counts)
print("### 连通块", len(labels))

coll = bpy.data.collections.new("BLOCKS")
bpy.context.scene.collection.children.link(coll)
mat = bpy.data.materials.new("M_BLK")
mat.use_nodes = True
bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if bsdf:
    bsdf.inputs["Base Color"].default_value = (0.62, 0.64, 0.66, 1)
    bsdf.inputs["Roughness"].default_value = 0.5
mat.diffuse_color = (0.62, 0.64, 0.66, 1)

info = []
for rank, oi in enumerate(order):
    lb = labels[oi]
    mask = flab == lb
    vids = np.unique(lp[mask])
    remap = np.full(nv, -1, dtype=np.int64)
    remap[vids] = np.arange(len(vids))
    faces = remap[lp[mask]]
    verts = co[vids]
    nm = bpy.data.meshes.new(f"blk{rank:03d}")
    nm.from_pydata(verts.tolist(), [], faces.tolist())
    nm.validate()
    ob = bpy.data.objects.new(f"BLK{rank:03d}", nm)
    nm.materials.append(mat)
    coll.objects.link(ob)
    info.append({"name": f"BLK{rank:03d}", "faces": int(mask.sum()), "verts": int(len(vids)),
                 "min": [round(float(verts[:, i].min()), 4) for i in range(3)],
                 "max": [round(float(verts[:, i].max()), 4) for i in range(3)],
                 "ctr": [round(float((verts[:, i].min() + verts[:, i].max()) / 2), 4) for i in range(3)]})

bpy.data.objects.remove(big, do_unlink=True)
json.dump(info, open(P_IDX, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
bpy.ops.wm.save_as_mainfile(filepath=P_BLOCK)
print("### 拆出 %d 块，保存 %s" % (len(info), P_BLOCK))
for d in info[:15]:
    print("###", d["name"], d["faces"], d["min"], d["max"])
