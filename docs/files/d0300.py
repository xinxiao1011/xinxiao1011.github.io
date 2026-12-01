import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                c=n.inputs["Base Color"].default_value; m.diffuse_color=(c[0],c[1],c[2],1.0); break
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}: bpy.data.objects.remove(o,do_unlink=True)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
sc.frame_set(1)
def iso(tag, names, target, ortho, extra=0.30):
    for o in bpy.data.objects:
        if o.type!='MESH': continue
        keep = (o.name in names) or (extra and o.name.startswith(("补_"+extra,)))
        o.hide_render = not keep
    t=Vector(target)
    cam.location = t + Vector((0.0, 0.0, 3.0))
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z','Y').to_euler()
    cd.type='ORTHO'; cd.ortho_scale=ortho
    sc.render.resolution_x, sc.render.resolution_y = 700, 700
    sc.render.filepath = OUT + tag + ".png"
    bpy.ops.render.render(write_still=True); print("=== ", tag)
# q1 候选：补_白平台
iso("iso_plat", {"补_白平台_座","补_白平台_垫","补_白平台_白块","补_白平台_压条"}, (0.500,-1.265,1.0), 0.34, None)
# q3 候选：GZTJXB.114 及其附件
iso("iso_114", {"GZTJXB.114","GZTJXB.109","GZTJXB.110","GZTJXB.111","GZTJXB.113","GZTJXB.115","GZTJXB.116"}, (1.018,-1.035,1.05), 0.36, None)
# q3 候选2：GZTJXB.031 台面
iso("iso_031", {"GZTJXB.031"}, (0.680,-0.644,1.10), 0.40, None)
# q3 候选3：加热台现状
iso("iso_heat", {"补_加热台_底板","补_加热台_机身","补_加热台_隔热层","补_加热台_台面",
                 "补_加热台_控制盒","补_加热台_显示窗","补_加热台_线盒"}, (0.740,-1.250,1.0), 0.36, None)
