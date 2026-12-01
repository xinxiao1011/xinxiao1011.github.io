import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.55,0.58,0.62)
sc.render.resolution_x=1100; sc.render.resolution_y=860
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=45
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for fr,pos,tgt in ((48,(0.95,-2.55,1.45),(1.00,-1.30,1.00)),
                   (70,(0.60,-2.60,1.55),(0.95,-1.35,1.10)),
                   (70,(1.70,-2.30,1.50),(1.00,-1.40,1.15)),
                   (115,(0.30,-2.45,1.45),(0.45,-1.50,1.05))):
    sc.frame_set(fr)
    cam.location=pos
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,f"c4_f{fr}_{int(pos[0]*100)}.png")
    bpy.ops.render.render(write_still=True)
    print("###",fr,pos)
