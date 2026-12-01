import bpy, os
from mathutils import Vector

BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"

bpy.ops.wm.open_mainfile(filepath=BLEND)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

info = []
for o in meshes:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    vol = (mx.x-mn.x)*(mx.y-mn.y)*(mx.z-mn.z)
    info.append((vol, o.name, mn, mx, len(o.data.polygons)))

info.sort(reverse=True, key=lambda t: t[0])
print("=== 最大体积对象 ===")
for vol, name, mn, mx, np in info[:16]:
    print(f"{name:14s} vol={vol:7.4f} min=({mn.x:.3f},{mn.y:.3f},{mn.z:.3f}) max=({mx.x:.3f},{mx.y:.3f},{mx.z:.3f}) faces={np}")

# 桌面高度：找最大水平板
plates = [t for t in info if (t[3].z - t[2].z) < 0.08 and (t[3].x-t[2].x) > 0.6 and (t[3].y-t[2].y) > 0.6]
print("=== 水平大板（疑似台面/柜顶） ===")
for vol, name, mn, mx, np_ in plates[:8]:
    print(f"{name} z:{mn.z:.3f}~{mx.z:.3f}  x:{mn.x:.2f}~{mx.x:.2f} y:{mn.y:.2f}~{mx.y:.2f}")

# 渲染设置
for name, loc, energy in [("K", (2.4, -3.6, 4.2), 400), ("F1", (-2.2, -1.2, 2.6), 160), ("F2", (1.0, 2.4, 2.2), 120)]:
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.size = 4
    lo = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(lo)
    lo.location = loc
    d = Vector((0.6, -1.2, 0.9)) - Vector(loc)
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

world = bpy.data.worlds.new("W"); bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.9, 0.9, 0.92, 1); bg.inputs[1].default_value = 0.6

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 32
scene.render.resolution_x = 1200
scene.render.resolution_y = 860
scene.view_settings.view_transform = 'AgX'
scene.view_settings.exposure = 0.2

cam_data = bpy.data.cameras.new("Cam"); cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.collection.objects.link(cam); scene.camera = cam
cam_data.lens = 45

center = Vector((0.63, -1.17, 0.95))
shots = {
    "iso":   (Vector((2.6, -3.4, 2.3)), center),
    "front": (Vector((0.9, -3.9, 1.4)), Vector((0.63, -1.2, 0.95))),
    "left":  (Vector((-1.8, -0.9, 1.6)), Vector((0.5, -0.7, 1.0))),
    "table": (Vector((1.9, -2.2, 2.1)), Vector((0.55, -1.0, 0.95))),
    "under": (Vector((2.0, -2.0, 0.45)), Vector((0.6, -1.2, 0.6))),
}
for name, (pos, tgt) in shots.items():
    cam.location = pos
    cam.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(OUT, f"qc_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)
