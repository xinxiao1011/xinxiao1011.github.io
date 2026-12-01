import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True
sc.render.resolution_x = 1200; sc.render.resolution_y = 800
cam_data = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cam_data)
sc.collection.objects.link(cam); sc.camera = cam
cam_data.lens = 40
for f in (1, 44, 110):
    sc.frame_set(f)
    pts = []
    for o in bpy.data.objects:
        if o.type == 'MESH':
            for c in o.bound_box:
                pts.append(o.matrix_world @ Vector(c))
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    ctr = (mn + mx) / 2
    print(f"=== f{f} bbox min=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f}) max=({mx.x:.2f},{mx.y:.2f},{mx.z:.2f})")
    cam.location = Vector((ctr.x + 2.6, ctr.y - 2.8, ctr.z + 2.0))
    d = Vector(ctr) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f"blend_f{f}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", f)
