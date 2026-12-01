import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for n in m.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED':
            c=n.inputs["Base Color"].default_value
            try: m.diffuse_color=(c[0]**0.4545,c[1]**0.4545,c[2]**0.4545,1)
            except Exception: pass
            break
sc=bpy.context.scene; sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'; sh.show_cavity=True
sc.render.resolution_x=1000; sc.render.resolution_y=850
cd=bpy.data.cameras.new("H"); cam=bpy.data.objects.new("H",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.frame_set(1)
for nm,pos,tgt,lens in (("hmi_front",(0.895,-1.05,1.02),(0.895,-0.448,0.95),58),
                        ("hmi_side",(1.42,-0.75,1.12),(0.895,-0.448,0.95),55)):
    cam.location=Vector(pos); cd.lens=lens
    d=Vector(tgt)-cam.location
    cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,nm+".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED",nm)
