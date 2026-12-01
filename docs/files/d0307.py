import bpy, math
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
sc.frame_set(1)
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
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

def shot(name, pos, tgt, lens=85, res=(1000, 1000)):
    cam_d.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = res
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)

shot("n_waistA", (0.95, -1.72, 1.22), (0.46, -1.02, 1.13))
shot("n_waistC", (0.46, -0.20, 1.34), (0.46, -1.00, 1.14))
shot("n_waistD", (0.46, -1.95, 1.55), (0.46, -1.00, 1.15), lens=60)
shot("n_heat", (1.55, -1.35, 1.55), (1.00, -0.60, 0.92), lens=60, res=(1100, 900))
shot("n_heat2", (0.60, -0.05, 1.45), (1.00, -0.60, 0.92), lens=60, res=(1100, 900))
shot("n_panel", (1.55, -0.95, 1.45), (0.95, -0.45, 0.98), lens=60, res=(1100, 900))
