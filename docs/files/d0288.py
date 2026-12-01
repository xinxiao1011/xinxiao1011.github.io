import bpy, math, sys
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene

# 原件里没有补件，隐藏台面以外的东西没必要；直接渲染
for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cam_d = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True
sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.resolution_x = 1000
sc.render.resolution_y = 1000
sc.render.image_settings.file_format = 'PNG'
cam_d.type = 'PERSP'; cam_d.lens = 85


def shot(name, pos, tgt):
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)


shot("o_waistA", (0.95, -1.72, 1.22), (0.46, -1.02, 1.13))
shot("o_waistD", (0.46, -2.30, 1.35), (0.46, -1.02, 1.12))
shot("o_full", (2.10, -3.30, 1.90), (0.55, -1.00, 1.15))
shot("o_wrist", (0.90, -2.10, 1.95), (0.46, -1.50, 1.72))
