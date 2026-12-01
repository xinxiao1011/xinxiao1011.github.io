# -*- coding: utf-8 -*-
"""洋红背景检测：肘部/腕部有贯穿缝隙时会亮成洋红。"""
import bpy, os
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = False; sh.show_cavity = False; sh.show_object_outline = False
w = sc.world or bpy.data.worlds.new("W"); sc.world = w
w.use_nodes = False
w.color = (1.0, 0.0, 1.0)
sc.render.film_transparent = False
sc.render.resolution_x = 1000; sc.render.resolution_y = 760
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 60
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"

SHOTS = []
for fr in (1, 48, 120):
    SHOTS += [
        (f"mg4_{fr}_a", fr, (1.30, -1.95, 1.85), None),
        (f"mg4_{fr}_b", fr, (1.30, -0.60, 1.60), None),
        (f"mg4_{fr}_c", fr, (1.20, -1.90, 1.10), None),
    ]
for k, fr, pos, tgt in SHOTS:
    sc.frame_set(fr)
    bpy.context.view_layer.update()
    j3 = bpy.data.objects['RIG_J3']
    t = j3.matrix_world.translation.copy()
    cam.location = Vector(pos) if tgt is None else Vector(tgt)
    if tgt is None:
        # 朝向肘部，距离 0.9m
        d = (cam.location - t).normalized()
        cam.location = t + d * 0.95
        t = t + Vector((0, 0, 0.02))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, k + ".png")
    bpy.ops.render.render(write_still=True)
    print("###", k, "肘部世界坐标", [round(v, 3) for v in t])
