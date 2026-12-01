# -*- coding: utf-8 -*-
"""同一相机参数分别渲染 新 STL 场景 / 旧模型，用于比对。"""
import bpy, os, sys
from mathutils import Vector

OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
NEW = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
OLD = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"

SHOTS = {
    # name: (cam pos, target, ortho scale or None)
    "cmp_iso":  ((2.35, -3.10, 2.10), (0.63, -1.18, 0.90), None),
    "cmp_front": ((0.63, -3.95, 1.05), (0.63, -1.18, 0.95), None),
    "cmp_arm":  ((1.30, -2.10, 1.62), (0.46, -1.05, 1.32), None),
    "cmp_armf": ((0.46, -2.30, 1.35), (0.46, -1.05, 1.30), None),
    "cmp_top":  ((0.63, -1.14, 3.60), (0.63, -1.18, 0.90), 2.75),
}


def setup(path, tag):
    bpy.ops.wm.open_mainfile(filepath=path)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'MATERIAL'
    sh.show_shadows = True
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = False
    sc.world = sc.world or bpy.data.worlds.new("W")
    sc.world.color = (0.55, 0.58, 0.62)
    sc.render.resolution_x = 1200
    sc.render.resolution_y = 860
    cd = bpy.data.cameras.new("CMP_C")
    cam = bpy.data.objects.new("CMP_C", cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    cd.lens = 45
    for name, (pos, tgt, os_) in SHOTS.items():
        cam.location = pos
        cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        if os_:
            cd.type = 'ORTHO'; cd.ortho_scale = os_
        else:
            cd.type = 'PERSP'
        sc.render.filepath = os.path.join(OUT, f"{tag}_{name}.png")
        bpy.ops.render.render(write_still=True)
        print("###", tag, name)


setup(NEW, "n9")
setup(OLD, "o9")
