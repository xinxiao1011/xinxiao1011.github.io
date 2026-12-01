import bpy
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True
sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.image_settings.file_format = 'PNG'
sc.frame_set(1)
def shot(name, pos, tgt, res=(1200,1000), lens=40, ortho=None):
    cd.type = 'ORTHO' if ortho else 'PERSP'
    if ortho: cd.ortho_scale = ortho
    else: cd.lens = lens
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True); print("=== ", name)
# 全台俯视
shot("m_top", (0.60, -1.00, 3.0), (0.60, -1.00, 0.9), ortho=1.45, res=(1400,1700))
# 右侧区（白平台/电子秤/加热台/料槽）俯视放大
shot("m_right", (0.62, -1.28, 2.0), (0.62, -1.28, 0.9), ortho=0.62, res=(1100,1100))
