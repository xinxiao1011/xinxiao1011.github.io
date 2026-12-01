import bpy
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
COLORS = {'J1':(0.9,0.1,0.1),'J2':(0.15,0.7,0.2),'J3':(0.15,0.35,0.95),
          'J5':(0.0,0.85,0.9),'J4':(0.95,0.8,0.1),'J6':(0.85,0.15,0.85)}
def mat(name, rgb):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes=True
    b = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value=(*rgb,1)
    b.inputs['Roughness'].default_value=0.6
    b.inputs['Metallic'].default_value=0.0
    m.diffuse_color=(*rgb,1)
    return m
mats={k:mat("GRP_"+k,v) for k,v in COLORS.items()}
m_other = mat("GRP_other",(0.6,0.6,0.6))
cnt={}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    p = o.parent
    g = None
    while p:
        if p.name.startswith("RIG_"):
            g = p.name[4:]; break
        p = p.parent
    if not g:
        continue
    o.data.materials.clear()
    o.data.materials.append(mats[g])
    cnt[g]=cnt.get(g,0)+1
print("=== 着色件数", cnt)
# 隐藏台面补件与工件，只看机械臂
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith(("补_","工件_")) and not o.name.startswith("补_夹爪"):
        o.hide_render=True
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='FLAT'; sh.color_type='MATERIAL'
sh.show_shadows=False; sh.show_cavity=False
sc.render.image_settings.file_format='PNG'
def shot(name,pos,tgt,frame,res=(900,900),lens=60):
    sc.frame_set(frame)
    cd.type='PERSP'; cd.lens=lens
    cam.location=Vector(pos)
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.filepath=OUT+name+".png"; bpy.ops.render.render(write_still=True); print("=== ",name,frame)
shot("gr_1",(0.05,-2.45,1.95),(0.46,-1.25,1.55),1)
shot("gr_118",(0.05,-2.45,1.95),(0.46,-1.25,1.55),118)
