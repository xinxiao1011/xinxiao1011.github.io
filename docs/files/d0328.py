# -*- coding: utf-8 -*-
"""渲染装配体4（拆块后）多视角，检查整体布局。"""
import bpy, os, math
from mathutils import Vector

BLEND = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=BLEND)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sh.show_object_outline = False
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.55, 0.58, 0.62)
sc.render.resolution_x = 1240; sc.render.resolution_y = 900
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 45

SHOTS = {
    "k4_iso":   ((2.40, -3.20, 2.05), (0.63, -1.20, 0.85), None),
    "k4_front": ((0.63, -3.95, 1.10), (0.63, -1.20, 0.90), None),
    "k4_top":   ((0.63, -1.18, 3.70), (0.63, -1.18, 0.90), 2.70),
    "k4_right": ((2.70, -0.60, 1.55), (0.70, -1.20, 0.90), None),
    "k4_arm":   ((1.25, -2.10, 1.50), (0.46, -1.15, 1.25), None),
    "k4_end":   ((1.10, -2.30, 1.30), (0.46, -1.50, 1.58), None),
}
for k, (pos, tgt, os_) in SHOTS.items():
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    if os_:
        cd.type = 'ORTHO'; cd.ortho_scale = os_
    else:
        cd.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, k + ".png")
    bpy.ops.render.render(write_still=True)
    print("###", k)
