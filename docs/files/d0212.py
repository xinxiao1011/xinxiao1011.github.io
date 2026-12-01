# -*- coding: utf-8 -*-
"""对比：原始 GLB(bench_anim.glb) 里的夹爪装配关系 vs 当前 blend 里的。
目的：拿到"手指相对掌心的正确偏移"，作为绝对归位基准。"""
import bpy
from mathutils import Vector
import sys

def dump(path, label):
    bpy.ops.wm.open_mainfile(filepath=path) if path.endswith('.blend') else None
    print("###", label)

def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in ws) for i in range(3)]
    mx = [max(v[i] for v in ws) for i in range(3)]
    return mn, mx

# --- 1. 原始 GLB ---
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.import_scene.gltf(filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench_anim.glb")
bpy.context.view_layer.update()
print("### SRC bench_anim.glb")
for o in sorted(bpy.data.objects, key=lambda x: x.name):
    if o.type == 'MESH' and '夹爪' in o.name:
        mn, mx = bbox(o)
        print(f"  {o.name:26s} x{mn[0]:.4f}~{mx[0]:.4f} y{mn[1]:.4f}~{mx[1]:.4f} z{mn[2]:.4f}~{mx[2]:.4f}  loc{tuple(round(v,4) for v in o.location)} scl{tuple(round(v,3) for v in o.scale)}")
