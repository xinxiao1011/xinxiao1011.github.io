# -*- coding: utf-8 -*-
"""渲染 stl_scene.blend 的多视角，用于比对旧模型。"""
import bpy, math, os
from mathutils import Vector

BLEND = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=BLEND)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_shadows = True
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.show_object_outline = False
sc.render.film_transparent = False
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.55, 0.58, 0.62)
sc.render.resolution_x = 1280
sc.render.resolution_y = 900
sc.render.image_settings.file_format = 'PNG'

cam_data = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
cam_data.lens = 42

TGT = Vector((0.64, -1.19, 0.85))


def look(pos, tgt=TGT):
    cam.location = pos
    d = tgt - Vector(pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


shots = {
    "s9_iso":   (2.55, -3.05, 2.05),
    "s9_front": (0.64, -3.60, 1.05),
    "s9_top":   (0.66, -1.15, 3.60),
    "s9_right": (3.10, -1.20, 1.15),
    "s9_left":  (-1.85, -1.20, 1.15),
    "s9_back":  (0.64, 1.30, 1.55),
    "s9_arm":   (1.35, -2.05, 1.95),
}
for k, p in shots.items():
    look(p)
    if k == "s9_top":
        cam_data.type = 'ORTHO'
        cam_data.ortho_scale = 2.7
    else:
        cam_data.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, k + ".png")
    bpy.ops.render.render(write_still=True)
    print("###", k)
