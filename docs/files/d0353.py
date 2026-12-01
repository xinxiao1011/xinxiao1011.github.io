# -*- coding: utf-8 -*-
"""导入整机 STL（装配体4），检查原始坐标轴向，暂不套用映射。"""
import bpy, os, time
from mathutils import Vector

SRC = r"D:/WorkBuddy/芯片/工作台机械臂装配体4.STL"

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'

t0 = time.time()
bpy.ops.wm.stl_import(filepath=SRC, global_scale=1.0, use_scene_unit=False,
                      forward_axis='Y', up_axis='Z')
obs = [o for o in bpy.context.selected_objects if o.type == 'MESH']
print("### 导入", len(obs), "对象  %.1fs" % (time.time() - t0))

mn = [1e18] * 3
mx = [-1e18] * 3
tot = 0
for o in obs:
    tot += len(o.data.polygons)
    for c in o.bound_box:
        v = o.matrix_world @ Vector(c)
        for k in range(3):
            mn[k] = min(mn[k], v[k]); mx[k] = max(mx[k], v[k])
print("### 三角面", tot)
print("### 原始包围盒 min", [round(v, 2) for v in mn], "max", [round(v, 2) for v in mx])
print("### 尺寸", [round(mx[k] - mn[k], 2) for k in range(3)])

# 沿各轴做"水平面"检测：统计顶点在某一轴上高度直方图，找大面积平台
import numpy as np
big = max(obs, key=lambda o: len(o.data.polygons))
me = big.data
nv = len(me.vertices)
co = np.empty(nv * 3, dtype=np.float64)
me.vertices.foreach_get("co", co)
co = co.reshape(nv, 3)
print("### 最大对象", big.name, "vert", nv)
for k, ax in enumerate("XYZ"):
    h, edges = np.histogram(co[:, k], bins=60)
    top = np.argsort(-h)[:4]
    desc = ", ".join(f"{edges[i]:.0f}~{edges[i+1]:.0f}:{h[i]}" for i in sorted(top))
    print(f"### {ax} 直方图峰：{desc}")
