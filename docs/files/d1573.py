import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_cavity = True
sc.render.resolution_x = 1000; sc.render.resolution_y = 800
cam_data = bpy.data.cameras.new("V"); cam = bpy.data.objects.new("V", cam_data)
sc.collection.objects.link(cam); sc.camera = cam
SHOTS = {
  "light": ((1.85, 0.55, 1.75), (1.05, -0.14, 1.30), 55),
  "panel": ((1.15, -0.35, 1.55), (0.62, -0.72, 0.95), 55),
  "wrist": ((0.10, -2.35, 1.55), (0.62, -1.72, 1.42), 60),
  "table": ((0.55, -2.60, 2.35), (0.55, -1.35, 0.92), 38),
}
for f in (1, 60):
    sc.frame_set(f)
    for nm, (pos, tgt, lens) in SHOTS.items():
        cam.location = Vector(pos); cam_data.lens = lens
        d = Vector(tgt) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z','Y').to_euler()
        sc.render.filepath = os.path.join(OUT, "look_%s_%03d.png" % (nm, f))
        bpy.ops.render.render(write_still=True)
        print("RENDERED", nm, f)
