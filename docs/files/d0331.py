# -*- coding: utf-8 -*-
"""夹爪特写：当前状态 3 帧 x 2 机位，用于判断手指是否"装在掌上"。"""
import bpy, os, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True
sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_object_outline = False
sc.world = sc.world or bpy.data.worlds.new("W"); sc.world.color = (0.55, 0.58, 0.62)
sc.render.resolution_x = 760; sc.render.resolution_y = 760
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 70
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith(("工作台_台面", "工作台_柜体")):
        o.hide_render = True

VIEWS = ((-0.16, -0.26, 0.02), (0.20, -0.20, -0.06))
for fr in (1, 52, 120):
    sc.frame_set(fr)
    bpy.context.view_layer.update()
    t = bpy.data.objects['RIG_J6'].matrix_world @ Vector((0, -0.14, 0))
    for i, off in enumerate(VIEWS):
        cam.location = t + Vector(off)
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, f"g5_f{fr}_{i}.png")
        bpy.ops.render.render(write_still=True)
    print("### frame", fr, "done")
