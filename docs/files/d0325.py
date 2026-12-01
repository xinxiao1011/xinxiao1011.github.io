import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.55,0.58,0.62)
sc.render.resolution_x=900; sc.render.resolution_y=760
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=65
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
# 隐藏遮挡视线的框条（只做局部检查用）
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith(("工作台_台面","工作台_柜体")):
        o.hide_render=True
for fr,tag,off in ((48,"g48",(-0.22,-0.34,0.10)),(48,"g48b",(-0.05,-0.30,0.26)),
                   (130,"g130",(-0.20,-0.33,0.12))):
    sc.frame_set(fr); bpy.context.view_layer.update()
    t=bpy.data.objects['RIG_J6'].matrix_world @ Vector((0,-0.15,0))
    cam.location=t+Vector(off)
    cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,f"gr4_{tag}.png")
    bpy.ops.render.render(write_still=True)
    print("###",tag,[round(v,3) for v in t])
