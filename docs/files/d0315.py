import bpy
from mathutils import Vector

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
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
cd = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam)
sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.image_settings.file_format = 'PNG'
sc.frame_set(1)


def shot(name, pos, tgt, ortho=None, res=(1000, 1000), lens=60):
    cd.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cd.ortho_scale = ortho
    else:
        cd.lens = lens
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)


# 正射俯视（+x 向右、-y 向下）
shot("t_top", (0.60, -0.95, 3.2), (0.60, -0.95, 0.88), ortho=1.35, res=(1000, 1250))
# 操作者视角（站在 -y 侧向 +y 看，模拟实拍照片）
shot("t_op", (0.60, -3.10, 1.55), (0.62, -0.90, 0.95), lens=42, res=(1200, 1000))
# 反向（从 +y 侧看）
shot("t_rev", (0.60, 1.30, 1.55), (0.60, -0.95, 0.95), lens=42, res=(1200, 1000))
