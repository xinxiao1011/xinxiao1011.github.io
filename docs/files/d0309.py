import bpy
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks//"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type=='BSDF_PRINCIPLED':
                c=n.inputs["Base Color"].default_value
                m.diffuse_color=(c[0],c[1],c[2],1.0); break
# 隐藏所有补件，只看原件
for o in bpy.data.objects:
    if o.name.startswith(("补_","RIG_","关节_","工件_")):
        o.hide_render = True
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
def shot(name,pos,tgt,res=(1100,1100),lens=45,ortho=None):
    cd.type='ORTHO' if ortho else 'PERSP'
    if ortho: cd.ortho_scale=ortho
    else: cd.lens=lens
    cam.location=Vector(pos)
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.filepath=OUT+name+".png"
    bpy.ops.render.render(write_still=True); print("=== ",name)
shot("o7_top",(0.60,-0.95,3.2),(0.60,-0.95,0.88),ortho=1.30,res=(1000,1250))
shot("o7_obl",(0.10,-2.95,1.75),(0.62,-0.95,1.05),lens=32)
shot("o7_back",(1.05,-2.60,1.95),(0.70,-0.80,1.15),lens=40,res=(1100,1000))
