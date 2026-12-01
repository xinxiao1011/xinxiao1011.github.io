import bpy, math, sys
from mathutils import Vector, Matrix
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                c=n.inputs["Base Color"].default_value; m.diffuse_color=(c[0],c[1],c[2],1.0); break
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith(("补_","工件_")) and not o.name.startswith("补_夹爪"):
        o.hide_render=True
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}: bpy.data.objects.remove(o,do_unlink=True)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
P_OLD = Vector((0.4600, -1.0295, 1.7225))
LOCN = {'J1':Vector((0.4575,-0.992,0.880)),'J2':Vector((0.4600,-1.0295,1.2800)),
        'J3':P_OLD,'J5':Vector((0.4600,-1.4500,1.7680)),
        'J4':Vector((0.4600,-1.4500,1.7680)),'J6':Vector((0.4600,-1.5450,1.7680))}
j3 = bpy.data.objects['RIG_J3']
kids = [o for o in bpy.data.objects if o.parent==j3 and o.type=='MESH']
j5 = bpy.data.objects['RIG_J5']
CANDS = [("a",-1.0295,1.7225),("b",-1.1000,1.7600),("c",-1.1680,1.6750),("d",-1.1200,1.7200)]
def snapshot():
    return {o.name: o.data.copy() for o in kids}
base = snapshot()
for tag, py, pz in CANDS:
    P_NEW = Vector((0.4600, py, pz))
    for o in kids:
        o.data = base[o.name].copy()
        o.data.transform(Matrix.Translation(P_OLD - P_NEW))
    # 恢复各枢轴旋转为 0
    for k in ('J1','J2','J3','J5','J4','J6'):
        bpy.data.objects['RIG_'+k].rotation_euler = (0,0,0)
    j3.location = P_NEW
    # 子枢轴补偿
    d = P_NEW - P_OLD
    for k in ('J5','J4','J6'):
        e = bpy.data.objects['RIG_'+k]
        e.location = LOCN[k] - d
    bpy.context.view_layer.update()
    j3.rotation_euler = (math.radians(30),0,0)
    bpy.context.view_layer.update()
    for ang, nm in ((30,'p'),(-30,'m')):
        j3.rotation_euler = (math.radians(ang),0,0)
        bpy.context.view_layer.update()
        c = j3.matrix_world.translation.copy()
        cam.location = c + Vector((0.85, 0.10, 0.14))
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z','Y').to_euler()
        cd.type='PERSP'; cd.lens=80
        sc.render.resolution_x, sc.render.resolution_y = 700, 560
        sc.render.filepath = OUT + f"pv_{tag}_{nm}.png"
        bpy.ops.render.render(write_still=True)
    print("=== cand", tag, py, pz)
