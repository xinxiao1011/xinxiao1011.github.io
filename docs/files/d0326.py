import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=False; sh.show_cavity=False; sh.show_object_outline=True
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.65,0.67,0.70)
sc.render.resolution_x=800; sc.render.resolution_y=800
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd); sc.collection.objects.link(cam); sc.camera=cam
cd.type='ORTHO'; cd.ortho_scale=0.34
OUT=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
for fr,tag in ((48,"t48"),(52,"t52"),(130,"t130")):
    sc.frame_set(fr); bpy.context.view_layer.update()
    t=bpy.data.objects['RIG_J6'].matrix_world @ Vector((0,-0.15,0))
    cam.location=(t.x, t.y, t.z+0.60)
    cam.rotation_euler=(0,0,0)
    sc.render.filepath=os.path.join(OUT,f"gt_{tag}.png")
    bpy.ops.render.render(write_still=True)
    # 数值：四个手指件与工件的 x 范围
    for n in ("补_夹爪_指1","补_夹爪_指-1","补_夹爪_爪头1","工件_绿块"):
        o=bpy.data.objects.get(n)
        if not o: continue
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        print(f"### f{fr} {n:14s} x{min(v.x for v in ws):.3f}~{max(v.x for v in ws):.3f} "
              f"y{min(v.y for v in ws):.3f}~{max(v.y for v in ws):.3f} z{min(v.z for v in ws):.3f}~{max(v.z for v in ws):.3f}")
