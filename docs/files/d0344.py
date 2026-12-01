# -*- coding: utf-8 -*-
"""把 D:/WorkBuddy/芯片/*.STL 全部导入 Blender（统一到旧场景坐标系），并做重叠统计。

坐标推断：STL 为 SolidWorks 导出的 Y-up / mm 坐标，
旧场景为 Blender Z-up / m，映射 (x, y, z) = (X, -Z, Y) * 0.001。
"""
import bpy, os, glob, struct, math, json
from mathutils import Vector, Matrix

SRC = r"D:/WorkBuddy/芯片"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'

M = Matrix(((0.001, 0, 0, 0),
            (0, 0, -0.001, 0),
            (0, 0.001, 0, 0),
            (0, 0, 0, 1)))

palette = [(0.85, 0.30, 0.25), (0.25, 0.55, 0.85), (0.30, 0.70, 0.40), (0.90, 0.70, 0.20),
           (0.60, 0.40, 0.80), (0.30, 0.75, 0.75), (0.80, 0.50, 0.30), (0.50, 0.50, 0.55)]


def mkmat(name, rgb):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        out = next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')
        bsdf = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
        m.node_tree.links.new(bsdf.outputs[0], out.inputs[0])
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = 0.55
    m.diffuse_color = (*rgb, 1)
    return m


files = sorted(glob.glob(os.path.join(SRC, "*.STL")))
print("### 待导入", len(files), "个 STL")
loaded = []
for i, p in enumerate(files):
    base = os.path.basename(p).replace("工作台机械臂装配体3 - ", "").replace(".STL", "")
    try:
        bpy.ops.wm.stl_import(filepath=p, global_scale=1.0, use_scene_unit=False,
                              forward_axis='Y', up_axis='Z')
    except Exception as e:
        print("!! 导入失败", base, e)
        continue
    obs = [o for o in bpy.context.selected_objects]
    for o in obs:
        o.name = "STL_" + base[:44] + ("" if len(obs) == 1 else f"_{o.name[-3:]}")
        o.matrix_world = M @ o.matrix_world
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        o.data.materials.clear()
        o.data.materials.append(mkmat("M_" + o.name[:32], palette[i % len(palette)]))
        for pg in o.data.polygons:
            pg.use_smooth = False
        loaded.append(o)
    print(f"### [{i+1}/{len(files)}] {base[:50]:52s} tris={len(loaded[-1].data.polygons) if obs else 0}")

mn = [1e9] * 3
mx = [-1e9] * 3
tot = 0
for o in loaded:
    tot += len(o.data.polygons)
    for c in o.bound_box:
        v = o.matrix_world @ Vector(c)
        for k in range(3):
            mn[k] = min(mn[k], v[k]); mx[k] = max(mx[k], v[k])
print("### 合并包围盒", [round(v, 4) for v in mn], "->", [round(v, 4) for v in mx])
print("### 总三角面", tot, " 对象数", len(loaded))

bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("### 已保存", OUT)
