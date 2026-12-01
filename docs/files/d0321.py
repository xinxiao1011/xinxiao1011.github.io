import bpy, math, sys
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
cam_d.type = 'ORTHO'
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True
sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.resolution_x = 900
sc.render.resolution_y = 900
sc.render.image_settings.file_format = 'PNG'

def top(name, cx, cy, S):
    cam.location = (cx, cy, 3.0)
    cam.rotation_euler = (0, 0, 0)
    cam_d.ortho_scale = S
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print(f"=== {name} c=({cx},{cy}) S={S}")

top("z_tables", 0.62, -0.34, 0.62)
top("z_scale", 0.60, -1.30, 0.55)
top("z_panel", 1.00, -0.46, 0.50)
top("z_mid", 0.30, -0.85, 0.55)
