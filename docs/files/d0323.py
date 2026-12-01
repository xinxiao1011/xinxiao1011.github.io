import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.55,0.58,0.62)
sc.render.resolution_x=1240; sc.render.resolution_y=900
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=45
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
SHOTS=[("w4_iso",(2.40,-3.20,2.05),(0.63,-1.20,0.85),None,1),
       ("w4_front",(0.63,-3.95,1.10),(0.63,-1.20,0.90),None,1),
       ("w4_arm1",(1.30,-2.10,1.55),(0.46,-1.15,1.30),None,1),
       ("w4_elb1",(1.15,-1.95,1.72),(0.455,-1.03,1.55),None,1),
       ("w4_pick",(1.60,-2.10,1.45),(0.75,-1.35,1.10),None,48),
       ("w4_place",(0.95,-2.30,1.55),(0.42,-1.50,1.00),None,120),
       ("w4_arm48",(1.30,-2.30,1.55),(0.60,-1.35,1.25),None,48),
       ("w4_arm120",(1.30,-2.30,1.55),(0.60,-1.35,1.25),None,120)]
for k,pos,tgt,os_,fr in SHOTS:
    sc.frame_set(fr)
    cam.location=pos
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    if os_: cd.type='ORTHO'; cd.ortho_scale=os_
    else: cd.type='PERSP'
    sc.render.filepath=os.path.join(OUT,k+".png")
    bpy.ops.render.render(write_still=True)
    print("###",k)
