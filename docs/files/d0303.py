import bpy, time
from mathutils import Vector

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"


def prep():
    sc = bpy.context.scene
    for m in bpy.data.materials:
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    c = n.inputs["Base Color"].default_value
                    m.diffuse_color = (c[0], c[1], c[2], 1.0)
                    break
    for o in list(bpy.data.objects):
        if o.type in {'LIGHT', 'CAMERA'}:
            bpy.data.objects.remove(o, do_unlink=True)
    cam_d = bpy.data.cameras.new("C")
    cam = bpy.data.objects.new("C", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
    sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
    sc.render.resolution_x = 900
    sc.render.resolution_y = 900
    cam_d.type = 'PERSP'; cam_d.lens = 70
    return sc, cam


def shot(sc, cam, name, pos=(1.60, -1.10, 1.60), tgt=(0.46, -1.10, 1.72)):
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)


# ---------- 1) 低模：复刻 build_lod 的减面规则后渲染 ----------
bpy.ops.wm.open_mainfile(filepath=ANIM)
arm = set()
for g in ('RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6'):
    e = bpy.data.objects.get(g)
    if e:
        for ch in e.children:
            arm.add(ch.name)
            for sub in ch.children:
                arm.add(sub.name)
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    o.data.calc_loop_triangles()
    n = len(o.data.loop_triangles)
    if n < 200:
        continue
    ratio = (0.50 if n >= 2000 else 0.35) if o.name in arm else (0.20 if n >= 2000 else 0.40)
    md = o.modifiers.new("LOD", 'DECIMATE')
    md.decimate_type = 'COLLAPSE'
    md.ratio = ratio
    md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    try:
        bpy.ops.object.modifier_apply(modifier=md.name)
    except Exception:
        o.modifiers.remove(md)
sc, cam = prep()
sc.frame_set(1)
bpy.context.view_layer.update()
shot(sc, cam, "k_liteC")
shot(sc, cam, "k_liteA", (1.35, -2.05, 2.05), (0.46, -1.10, 1.72))

# ---------- 2) 高模：隐藏 GZTJXB.132 看是否就是那块板 ----------
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc, cam = prep()
sc.frame_set(1)
bpy.context.view_layer.update()
target = bpy.data.objects.get('GZTJXB.132')
print("=== GZTJXB.132 尺寸:", tuple(round(v, 4) for v in target.dimensions),
      "材质:", target.data.materials[0].name if target.data.materials else "无")
target.hide_render = True
shot(sc, cam, "k_no132C")
target.hide_render = False

# ---------- 3) 只显示 GZTJXB.132 ----------
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.hide_render = (o.name != 'GZTJXB.132')
shot(sc, cam, "k_only132C")
