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
sc.render.resolution_x = 900
sc.render.resolution_y = 900

COLOR = {'RIG_J1': (1, .18, .18), 'RIG_J2': (.2, .95, .35),
         'RIG_J3': (.2, .5, 1), 'RIG_J5': (1, .88, .1)}
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.color = (.70, .70, .72, 1)
for g, c in COLOR.items():
    e = bpy.data.objects.get(g)
    if not e:
        continue
    for ch in e.children:
        ch.color = (*c, 1)

cam_data = bpy.data.cameras.new("QC")
cam = bpy.data.objects.new("QC", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
cam_data.lens = 45

# 侧视（从 +X 看过来，正对 y-z 平面）：基座立柱应始终保持竖直
VIEWS = {
    "side": ((2.95, -1.10, 1.30), (0.46, -1.10, 1.28)),
    "q7":   ((2.15, -2.75, 1.95), (0.46, -1.15, 1.25)),
}
for name, (pos, tgt) in VIEWS.items():
    cam.location = Vector(pos)
    d = Vector(tgt) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    for f in (1, 48, 60, 96, 118, 176):
        sc.frame_set(f)
        sc.render.filepath = os.path.join(OUT, f"seq_{name}_{f:03d}.png")
        bpy.ops.render.render(write_still=True)
        print("RENDERED", name, f)

# 数值检查：J1 组的顶面高度、J2 枢轴世界坐标、末端世界坐标
j1 = bpy.data.objects.get('RIG_J1')
j2 = bpy.data.objects.get('RIG_J2')
for f in (1, 48, 60, 96, 118, 176):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    zs = []
    for ch in j1.children:
        if ch.type == 'MESH':
            for c in ch.bound_box:
                zs.append((ch.matrix_world @ Vector(c)).z)
    p2 = (j2.matrix_world @ Vector((0, 0, 0))) if j2 else Vector((0, 0, 0))
    tip = None
    for nm in ('补_夹爪_蓝色本体',):
        o = bpy.data.objects.get(nm)
        if o:
            tip = o.matrix_world @ Vector((0, 0, 0))
    print(f"=== f{f:3d} J1顶面z={max(zs):.4f} J1底面z={min(zs):.4f} "
          f"J2枢轴={tuple(round(v,3) for v in p2)} 夹爪={(tuple(round(v,3) for v in tip) if tip else None)}")
