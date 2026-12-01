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
sh.show_shadows=False; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
def shot(name,frame,pos=(1.45,-1.20,1.70),tgt=(0.46,-1.18,1.70),res=(1000,700),lens=85):
    sc.frame_set(frame)
    cd.type='PERSP'; cd.lens=lens
    cam.location=Vector(pos)
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.filepath=OUT+name+".png"; bpy.ops.render.render(write_still=True); print("=== ",name,frame)
for f in (1,48,96,118,180):
    shot(f"es_{f}",f)
