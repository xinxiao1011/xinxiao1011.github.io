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
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA'}: bpy.data.objects.remove(o,do_unlink=True)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
sc.frame_set(1)
def shot(name,pos,tgt,res=(1000,800),lens=50,ortho=None):
    cd.type='ORTHO' if ortho else 'PERSP'
    if ortho: cd.ortho_scale=ortho
    else: cd.lens=lens
    cam.location=Vector(pos)
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.filepath=OUT+name+".png"; bpy.ops.render.render(write_still=True); print("=== ",name)
# 加热台特写（俯视 + 前视）
shot("f8_heat_top",(0.508,-1.318,2.0),(0.508,-1.318,0.90),ortho=0.40,res=(800,800))
shot("f8_heat_obl",(0.30,-1.90,1.25),(0.508,-1.318,0.93),lens=60,res=(900,760))
# 控制器特写
shot("f8_ctrl",(0.80,-0.95,1.30),(1.000,-0.470,0.94),lens=55,res=(900,760))
# 后右角（信号灯）
shot("f8_light",(0.72,-0.90,1.35),(1.060,-0.220,1.12),lens=50,res=(900,900))
# 整体斜视
shot("f8_wide",(0.05,-3.10,1.85),(0.62,-1.00,1.02),lens=30,res=(1300,900))
