import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.55,0.58,0.62)
sc.render.resolution_x=1240; sc.render.resolution_y=900
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=42
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
DIRS={"f":(-0.12,-0.95,0.30),"l":(-0.80,-0.62,0.26),"t":(0.05,-0.30,0.95)}
for fr,tag in ((48,"pick"),(120,"place"),(60,"lift"),(1,"home")):
    sc.frame_set(fr); bpy.context.view_layer.update()
    j6=bpy.data.objects['RIG_J6'].matrix_world.translation.copy()
    for dk,dv in DIRS.items():
        d=Vector(dv).normalized()
        cam.location=j6+d*1.15
        cam.rotation_euler=(j6-cam.location).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(OUT,f"a4_{tag}_{dk}.png")
        bpy.ops.render.render(write_still=True)
    print("###",tag,[round(v,3) for v in j6])
