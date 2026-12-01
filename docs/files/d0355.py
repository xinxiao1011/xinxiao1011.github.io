import bpy, math, sys
from mathutils import Vector, Matrix

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
R = float(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else 0.105
TAG = sys.argv[sys.argv.index("--") + 2] if "--" in sys.argv and len(sys.argv) > sys.argv.index("--") + 2 else "x"

bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
P2 = Vector((0.4600, -1.1000, 1.7350))
j3 = bpy.data.objects['RIG_J3']

# 删掉旧的肘圆柱
for o in list(bpy.data.objects):
    if o.name.startswith("关节_肘"):
        bpy.data.objects.remove(o, do_unlink=True)

arm_mat = bpy.data.objects['GZTJXB.173'].data.materials[0]
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=R, depth=0.126,
                                    location=(P2.x, P2.y, P2.z),
                                    rotation=(0, math.radians(90), 0))
drum = bpy.context.object
drum.name = "关节_肘圆柱"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in drum.data.polygons:
    p.use_smooth = True
drum.data.materials.append(arm_mat)
drum.parent = j3
drum.matrix_world = Matrix.Translation((P2.x, P2.y, P2.z)) @ Matrix.Rotation(math.radians(90), 4, 'Y')
bpy.context.view_layer.update()

for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith(("补_", "工件_")):
        o.hide_render = True
for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sh.background_type = 'WORLD'
_w = bpy.data.worlds[0] if bpy.data.worlds else bpy.data.worlds.new("W")
sc.world = _w
_w.color = (1.0, 0.0, 1.0)      # 洋红背景：任何透光的缝都会亮成洋红
sc.render.image_settings.file_format = 'PNG'
sc.render.resolution_x, sc.render.resolution_y = 1000, 850

VIEWS = {"f": (1.10, -1.05, 0.30), "r": (1.15, 0.10, 0.30), "s": (0.02, -0.35, 0.55)}
for f in (1, 48, 96, 118):
    sc.frame_set(f); bpy.context.view_layer.update()
    c = j3.matrix_world.translation.copy()
    for k, off in VIEWS.items():
        cam.location = c + Vector(off)
        cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cd.type = 'PERSP'; cd.lens = 55
        sc.render.filepath = OUT + f"p{TAG}_{f}_{k}.png"
        bpy.ops.render.render(write_still=True)
print("=== done R=", R, "tag", TAG)
