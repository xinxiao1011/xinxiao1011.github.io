import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
w=sc.world or bpy.data.worlds.new("W"); sc.world=w; w.use_nodes=False; w.color=(1.0,0,1.0)
sc.render.resolution_x=900; sc.render.resolution_y=800
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=60
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for fr in (1,48,96,120):
    sc.frame_set(fr); bpy.context.view_layer.update()
    t=Vector((0.455,-1.025,0.90))
    cam.location=t+Vector((0.55,-0.75,0.35))
    cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,f"wa4_{fr}.png")
    bpy.ops.render.render(write_still=True)
    print("###",fr)
