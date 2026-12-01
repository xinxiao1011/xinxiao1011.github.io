import bpy, os
from mathutils import Vector

OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'OBJECT'
sh.show_cavity = True
sc.render.resolution_x = 1000
sc.render.resolution_y = 900

COLOR = {'RIG_J1': (1, .18, .18), 'RIG_J2': (.2, .95, .35),
         'RIG_J3': (.2, .5, 1), 'RIG_J4': (1, .9, .1), 'RIG_J6': (1, .45, .9)}
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.color = (.70, .70, .72, 1)
for g, c in COLOR.items():
    e = bpy.data.objects.get(g)
    if not e:
        continue
    for ch in e.children:
        if ch.type == 'MESH':
            ch.color = (*c, 1)

cam_data = bpy.data.cameras.new("QC")
cam = bpy.data.objects.new("QC", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
cam_data.lens = 85

j5 = bpy.data.objects['RIG_J5']
for f in (1, 48, 96, 118):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    W = j5.matrix_world.translation.copy()
    # 腕部近景：从右前上方看腕与夹爪
    tgt = Vector((W.x, W.y, W.z - 0.10))
    pos = tgt + Vector((0.42, -0.34, 0.26))
    cam.location = pos
    cam_data.lens = 60
    d = tgt - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f"k_wrist_{f:03d}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED wrist", f)
