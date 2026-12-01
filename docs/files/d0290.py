import bpy, math
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
sc.frame_set(1)

# 材质视口色 = 本体颜色
for m in bpy.data.materials:
    c = None
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                break
    if c:
        m.diffuse_color = (c[0], c[1], c[2], 1.0)

for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)

cam_d = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_shadows = True
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sc.render.film_transparent = False
sc.render.resolution_x = 1200
sc.render.resolution_y = 1200
sc.render.image_settings.file_format = 'PNG'

def shot(name, pos, target, ort=0.9, persp=False):
    cam_d.type = 'PERSP' if persp else 'ORTHO'
    cam_d.ortho_scale = ort
    cam_d.lens = 60
    cam.location = Vector(pos)
    d = Vector(target) - Vector(pos)
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)

# 机械臂腕部特写（正前方偏右）
shot("c_wristA", (0.90, -2.35, 1.95), (0.46, -1.44, 1.62), 0.55, persp=True)
# 机械臂腕部特写（左侧）
shot("c_wristB", (-0.20, -2.10, 1.85), (0.46, -1.44, 1.60), 0.55, persp=True)
# 肘部特写
shot("c_elbow", (0.95, -2.30, 2.05), (0.46, -1.25, 1.72), 0.55, persp=True)
# 工位/按钮区
shot("c_panel", (0.955, -0.90, 1.55), (0.985, -0.45, 0.98), 0.60, persp=True)
# 台面俯视
shot("c_flat", (0.70, -1.20, 3.2), (0.60, -1.15, 0.95), 1.30)
# 全景
shot("c_wide", (2.20, -3.05, 2.55), (0.60, -1.05, 1.00), 2.10)
