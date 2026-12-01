import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks//"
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
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.image_settings.file_format = 'PNG'
sc.frame_set(1)
def shot(name, pos, tgt, res=(1200,1000), lens=40, ortho=None):
    cd.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cd.ortho_scale = ortho
    else: cd.lens = lens
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True); print("=== ", name)
# 模拟实拍机位：左前方偏低、广角
shot("ph_a", (0.10, -3.35, 1.62), (0.62, -0.95, 1.00), lens=30)
shot("ph_b", (1.55, -3.10, 1.70), (0.55, -0.95, 0.98), lens=30)
# 俯视正射
shot("ph_top", (0.60, -0.95, 3.2), (0.60, -0.95, 0.88), ortho=1.30, res=(1000,1250))
# 肘部特写（检查盖板是否恢复）
shot("ph_elbow", (0.05, -2.10, 1.90), (0.46, -1.30, 1.72), lens=85, res=(900,900))
shot("ph_elbow2", (0.85, -1.95, 2.00), (0.46, -1.28, 1.72), lens=85, res=(900,900))
