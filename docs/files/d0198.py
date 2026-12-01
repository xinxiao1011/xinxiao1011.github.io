# -*- coding: utf-8 -*-
"""洋红背景逐帧检查肘部透光缝。"""
import bpy, os
from mathutils import Vector

BLEND = r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=BLEND)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_shadows = False
sh.show_cavity = False
sh.background_type = 'WORLD'
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (1.0, 0.0, 1.0)          # 洋红：任何穿孔都会亮出来
sc.render.film_transparent = False
sc.render.resolution_x = 900
sc.render.resolution_y = 900
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
cd.lens = 85
j3 = bpy.data.objects['RIG_J3']
for fr, off, name in ((1, (0.75, -0.85, 0.55), "mx1"),
                      (48, (0.80, -0.80, 0.50), "mx48"),
                      (96, (0.80, -0.80, 0.50), "mx96"),
                      (120, (0.80, -0.80, 0.50), "mx120"),
                      (1, (0.10, -1.30, 0.10), "mx1b"),
                      (120, (0.10, -1.25, 0.15), "mx120b")):
    sc.frame_set(fr)
    bpy.context.view_layer.update()
    tgt = j3.matrix_world.translation.copy()
    cam.location = tgt + Vector(off)
    cam.rotation_euler = (tgt - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("###", name, "tgt", [round(v, 3) for v in tgt])
