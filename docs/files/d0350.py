# -*- coding: utf-8 -*-
"""对主体单网格做连通分量分析，恢复“零件”分组。"""
import bpy, time
import numpy as np

SCENE = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
bpy.ops.wm.open_mainfile(filepath=SCENE)
big = max([o for o in bpy.data.objects if o.type == 'MESH'], key=lambda o: len(o.data.polygons))
me = big.data
nv = len(me.vertices); nf = len(me.polygons)
print(f"### 顶点 {nv}  面 {nf}  比值 {nv/max(nf,1):.2f}")

co = np.empty(nv * 3, dtype=np.float32)
me.vertices.foreach_get("co", co)
co = co.reshape(nv, 3)
loops = np.empty(nf * 3, dtype=np.int32)
me.polygons.foreach_get("vertices", loops)
loops = loops.reshape(nf, 3)

ea = np.concatenate([loops[:, 0], loops[:, 1], loops[:, 2]])
eb = np.concatenate([loops[:, 1], loops[:, 2], loops[:, 0]])

t0 = time.time()
parent = np.arange(nv, dtype=np.int32)
pa = parent
al = ea.tolist(); bl = eb.tolist()
for i in range(len(al)):
    a = al[i]
    while pa[a] != a:
        pa[a] = pa[pa[a]]
        a = pa[a]
    b = bl[i]
    while pa[b] != b:
        pa[b] = pa[pa[b]]
        b = pa[b]
    if a != b:
        pa[a] = b
for i in range(nv):
    x = i
    while pa[x] != x:
        pa[x] = pa[pa[x]]
        x = pa[x]
    pa[i] = x
print("### 并查集耗时 %.1fs" % (time.time() - t0))

lab, cnt = np.unique(pa, return_counts=True)
print("### 连通块", len(lab))

# 每个面归属：取首顶点标签
flab = pa[loops[:, 0]]
order = np.argsort(-cnt)
print("\n### 前 45 大块：块号 / 顶点数 / 面数 / 包围盒(m) / 中心")
seg = np.empty((len(lab), 6), dtype=np.float32)
for k, l in enumerate(lab):
    m = flab == l
    if not m.any():
        seg[k] = 0
        continue
    vids = np.unique(loops[m].ravel())
    p = co[vids]
    seg[k] = [p[:, 0].min(), p[:, 0].max(), p[:, 1].min(), p[:, 1].max(), p[:, 2].min(), p[:, 2].max()]
face_of = np.zeros(len(lab), dtype=np.int32)
for k in range(len(lab)):
    face_of[k] = int((flab == lab[k]).sum())

for rank, idx in enumerate(order[:45]):
    l = lab[idx]
    s = seg[idx]
    print(f"{rank:3d} block#{l:6d} 面={face_of[idx]:7d}  x{s[0]:.3f}~{s[1]:.3f} y{s[2]:.3f}~{s[3]:.3f} z{s[4]:.3f}~{s[5]:.3f}")

np.save(r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/_blk_label.npy", flab)
np.save(r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/_blk_info.npy",
        np.column_stack([lab, face_of, seg]))
print("### 已保存标签")
