import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'OBJECT'; sh.show_cavity = True
sc.render.resolution_x = 1100; sc.render.resolution_y = 900
# 把 J1 组涂红、J2 组涂绿、J3 组涂蓝、J5 组涂黄，看清分组
COLOR = {'RIG_J1': (1, .15, .15), 'RIG_J2': (.15, 1, .3), 'RIG_J3': (.2, .5, 1), 'RIG_J5': (1, .9, .1)}
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.color = (.72, .72, .74, 1)
name2col = {}
for g, c in COLOR.items():
    e = bpy.data.objects.get(g)
    if not e: continue
    for ch in e.children:
        name2col[ch.name] = c
for n, c in name2col.items():
    bpy.data.objects[n].color = (*c, 1)
print("=== 着色部件:", len(name2col))
cam_data = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cam_data)
sc.collection.objects.link(cam); sc.camera = cam
for f in (1, 44, 96):
    sc.frame_set(f)
    for nm, pos, tgt, lens in (
        ("sh_a", (1.05, -1.75, 1.45), (0.46, -1.02, 1.20), 80),
        ("sh_b", (0.46, -0.35, 1.55), (0.46, -1.05, 1.25), 70),
    ):
        cam.location = Vector(pos); cam_data.lens = lens
        d = Vector(tgt) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(OUT, f"{nm}_f{f}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", nm, f)
