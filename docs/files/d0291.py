import bpy, sys
from mathutils import Vector

OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
ANIM = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
ORIG = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"


def setup():
    sc = bpy.context.scene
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


def shot(sc, cam, name, pos, tgt):
    cam.location = Vector(pos)
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = OUT + name + ".png"
    bpy.ops.render.render(write_still=True)
    print("=== ", name)


VIEWS = [
    ("A", (1.35, -2.05, 2.05), (0.46, -1.10, 1.72)),
    ("B", (0.46, -2.20, 2.05), (0.46, -1.10, 1.72)),
    ("C", (1.60, -1.10, 1.60), (0.46, -1.10, 1.72)),
]

# 原件（静态原始姿态）
bpy.ops.wm.open_mainfile(filepath=ORIG)
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
sc, cam = setup()
for k, pos, tgt in VIEWS:
    shot(sc, cam, f"e_orig{k}", pos, tgt)

# 动画版：关节全部归零（应还原成件的原始装配位置）
bpy.ops.wm.open_mainfile(filepath=ANIM)
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
sc, cam = setup()
sc.frame_set(1)
for o in bpy.data.objects:
    if o.type == 'EMPTY' and o.name.startswith("RIG_"):
        o.rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()
for k, pos, tgt in VIEWS:
    shot(sc, cam, f"e_zero{k}", pos, tgt)

# 动画版第1帧（真实工作姿态）
bpy.ops.wm.open_mainfile(filepath=ANIM)
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
sc, cam = setup()
sc.frame_set(1)
bpy.context.view_layer.update()
for k, pos, tgt in VIEWS:
    shot(sc, cam, f"e_home{k}", pos, tgt)
