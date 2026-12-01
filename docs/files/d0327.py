import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'; sh.show_object_outline=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.62,0.64,0.68)
sc.render.resolution_x=820; sc.render.resolution_y=700
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam; cd.lens=70
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for o in bpy.data.objects:
    if o.type=='MESH' and not (o.name.startswith("补_夹爪") or o.name.startswith("工件")):
        o.hide_render=True
def ctr(n):
    o=bpy.data.objects[n]; ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return sum(ws, Vector())/8
for fr,tag in ((48,"s48"),(52,"s52"),(130,"s130")):
    sc.frame_set(fr); bpy.context.view_layer.update()
    t=bpy.data.objects['RIG_J6'].matrix_world @ Vector((0,-0.109,0))
    a=(ctr("补_夹爪_指1")-ctr("补_夹爪_指-1")); a.z=0; a.normalize()
    side=Vector((0,0,1)).cross(a).normalized()
    for k,sgn in (("L",1),("R",-1)):
        cam.location=t+side*(0.30*sgn)+Vector((0,0,0.10))-a*0.10
        cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(OUT,f"gk_{tag}{k}.png")
        bpy.ops.render.render(write_still=True)
    print("###",tag,"指轴",[round(v,2) for v in a],"指间距",
          round((ctr("补_夹爪_指1")-ctr("补_夹爪_指-1")).length*1000),"mm")
