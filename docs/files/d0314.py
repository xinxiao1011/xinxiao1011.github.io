# -*- coding: utf-8 -*-
"""新 STL 版模型的多视角 + 多帧渲染验收。"""
import bpy, os, math
from mathutils import Vector

BLEND = r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend"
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
sc.render.resolution_x = 1240; sc.render.resolution_y = 880
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 45

SHOTS = {
    "v9_iso":   ((2.35, -3.10, 2.10), (0.63, -1.18, 0.90), None, 1),
    "v9_front": ((0.63, -3.95, 1.05), (0.63, -1.18, 0.95), None, 1),
    "v9_top":   ((0.63, -1.14, 3.60), (0.63, -1.18, 0.90), 2.75, 1),
    "v9_arm1":  ((1.35, -2.05, 1.45), (0.46, -1.10, 1.20), None, 1),
    "v9_arm48": ((1.35, -2.05, 1.45), (0.55, -1.35, 1.15), None, 48),
    "v9_elb1":  ((1.10, -1.85, 1.62), (0.46, -1.05, 1.53), None, 1),
    "v9_elb120": ((1.10, -1.85, 1.62), (0.50, -1.25, 1.45), None, 120),
    "v9_grip":  ((1.05, -2.20, 1.15), (0.62, -1.70, 1.02), None, 48),
}
for k, (pos, tgt, os_, fr) in SHOTS.items():
    sc.frame_set(fr)
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    if os_:
        cd.type = 'ORTHO'; cd.ortho_scale = os_
    else:
        cd.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, k + ".png")
    bpy.ops.render.render(write_still=True)
    print("###", k)
