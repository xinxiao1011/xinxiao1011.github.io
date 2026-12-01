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
    if o.type in {'LIGHT','CAMERA','FONT'}: bpy.data.objects.remove(o,do_unlink=True)
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
mk = bpy.data.materials.new("LBL"); mk.use_nodes=True
_b = next(n for n in mk.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
_b.inputs['Base Color'].default_value=(0.9,0.1,0.05,1); mk.diffuse_color=(0.9,0.1,0.05,1)
ITEMS = [("加热台", 0.508,-1.318,0.036),("控制器", 1.020,-0.505,0.030),
         ("三色灯", 1.078,-0.190,0.030),("电子秤", 0.310,-1.250,0.026),
         ("触摸屏", 1.030,-1.364,0.026),("料槽x3", 0.740,-1.460,0.026),
         ("送料台", 0.180,-0.780,0.026),("料盘塔", 0.862,-0.330,0.024),
         ("气动台", 0.108,-2.250,0.026),("传送带", 0.420,-1.760,0.026),
         ("按键工位A", 0.680,-0.389,0.024),("按键工位B", 0.680,-0.644,0.024)]
for txt,x,y,size in ITEMS:
    cu = bpy.data.curves.new(name="T", type='FONT')
    cu.body = txt; cu.size = size; cu.align_x='CENTER'; cu.align_y='CENTER'
    ob = bpy.data.objects.new("T_"+txt, cu)
    ob.location=(x,y,2.5); ob.rotation_euler=(0,0,0)
    sc.collection.objects.link(ob); ob.data.materials.append(mk)
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=1.16
cam.location=Vector((0.575,-1.22,3.0))
cam.rotation_euler=(Vector((0.575,-1.22,0.9))-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.resolution_x, sc.render.resolution_y = 1100, 1250
sc.render.filepath = OUT+"key_top.png"
bpy.ops.render.render(write_still=True); print("=== key_top")
