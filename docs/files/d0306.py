import bpy, math, os
from mathutils import Vector

OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend")

for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    b = None
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            b = n
            break
    if b:
        c = b.inputs["Base Color"].default_value
        try:
            m.diffuse_color = (c[0] ** 0.4545, c[1] ** 0.4545, c[2] ** 0.4545, 1)
        except Exception:
            pass

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.studio_light = 'paint.sl'
sh.color_type = 'MATERIAL'
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.show_shadows = True
sc.render.resolution_x = 1500
sc.render.resolution_y = 950
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.22, 0.24, 0.27)

cam_data = bpy.data.cameras.new("MV")
cam = bpy.data.objects.new("MV", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam

C = (0.55, -1.30, 1.20)
VIEWS = {
    "iso": ((2.25, -2.95, 2.25), C, 42),
    "op":  ((0.55, -3.30, 1.55), (0.55, -1.30, 1.20), 42),
}
for f in (20, 48, 96, 118):
    sc.frame_set(f)
    for nm, (pos, tgt, lens) in VIEWS.items():
        cam.location = Vector(pos)
        cam_data.lens = lens
        d = Vector(tgt) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, f"mv_{nm}_{f:03d}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", nm, f)
print("=== DONE")
