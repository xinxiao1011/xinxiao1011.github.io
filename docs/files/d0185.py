import bpy, math
from mathutils import Vector

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
sc.frame_set(1)
bpy.context.view_layer.update()

groups = {}
for n in ('J1', 'J2', 'J3', 'J5', 'J4', 'J6'):
    p = bpy.data.objects.get('RIG_' + n)
    if p:
        groups[n] = [o for o in bpy.data.objects if o.parent is p and o.type == 'MESH']

print("### 各组零件与包围盒（世界，frame1）")
for n, objs in groups.items():
    print(f"--- {n}: {len(objs)} 件")
    for o in sorted(objs, key=lambda x: x.name)[:60]:
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        print("   ", o.name,
              "x", round(min(v.x for v in bb), 3), round(max(v.x for v in bb), 3),
              "y", round(min(v.y for v in bb), 3), round(max(v.y for v in bb), 3),
              "z", round(min(v.z for v in bb), 3), round(max(v.z for v in bb), 3))

# 着色渲染：J2 红 / J3 蓝 / 其它灰
CMAP = {'J2': (0.85, 0.12, 0.10, 1), 'J3': (0.10, 0.28, 0.85, 1)}
GREY = (0.62, 0.62, 0.63, 1)
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    tag = None
    for n, objs in groups.items():
        if o in objs:
            tag = n
            break
    m = bpy.data.materials.new("dbg_" + o.name)
    m.use_nodes = False
    m.diffuse_color = CMAP.get(tag, GREY)
    o.data.materials.clear()
    o.data.materials.append(m)
    o.hide_render = tag is None

for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = False; sh.show_cavity = False
sc.render.image_settings.file_format = 'PNG'
sc.render.resolution_x, sc.render.resolution_y = 1000, 850
P2 = Vector((0.4600, -1.1000, 1.7350))
for k, off in (("f", (0.95, -0.95, 0.25)), ("r", (1.00, 0.10, 0.25)), ("s", (0.05, -0.30, 0.50))):
    cam.location = P2 + Vector(off)
    cam.rotation_euler = (P2 - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cd.type = 'PERSP'; cd.lens = 55
    sc.render.filepath = OUT + f"g9col_{k}.png"
    bpy.ops.render.render(write_still=True)
print("=== ok")
