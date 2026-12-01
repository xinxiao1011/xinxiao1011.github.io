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
                c=n.inputs["Base Color"].default_value
                m.diffuse_color=(c[0],c[1],c[2],1.0); break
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
j3 = bpy.data.objects['RIG_J3']
for f in (1,48,96,118,180):
    sc.frame_set(f); bpy.context.view_layer.update()
    c = j3.matrix_world.translation.copy()
    cam.location = c + Vector((0.95, 0.05, 0.10))
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z','Y').to_euler()
    cd.type='PERSP'; cd.lens=75
    sc.render.resolution_x, sc.render.resolution_y = 900, 700
    sc.render.filepath = OUT + f"es2_{f}.png"
    bpy.ops.render.render(write_still=True); print("=== ", f, "elbow", tuple(round(v,3) for v in c))
