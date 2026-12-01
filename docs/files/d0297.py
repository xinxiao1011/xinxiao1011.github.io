import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.55,0.58,0.62)
sc.render.resolution_x=1000; sc.render.resolution_y=760
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam
cd.lens=55
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for fr,pos,tgt,name in ((48,(1.00,-2.10,0.95),(0.66,-1.76,0.88),"g48"),
                        (120,(1.10,-1.95,0.92),(0.74,-1.47,0.88),"g120")):
    sc.frame_set(fr)
    cam.location=pos
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,f"close_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("###",name)
