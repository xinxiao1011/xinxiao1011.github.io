import bpy, os, sys
from mathutils import Vector
names=[a for a in sys.argv[sys.argv.index("--")+1:]] if "--" in sys.argv else []
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=True
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.60,0.62,0.66)
sc.render.resolution_x=860; sc.render.resolution_y=680
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=50
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for nm in names:
    ob=bpy.data.objects.get(nm)
    if not ob: print("### 无",nm); continue
    # 同时显示传送带做参照
    for o in bpy.data.objects:
        if o.type=='MESH': o.hide_render = o.name not in (nm,)
    ws=[ob.matrix_world @ Vector(c) for c in ob.bound_box]
    ctr=sum(ws,Vector())/8; rad=max((v-ctr).length for v in ws)
    d=max(0.3, rad*3.0)
    cam.location=ctr+Vector((d*0.7,-d*0.75,d*0.5))
    cam.rotation_euler=(ctr-cam.location).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,f"sol4_{nm}.png")
    bpy.ops.render.render(write_still=True)
    print("###",nm)
