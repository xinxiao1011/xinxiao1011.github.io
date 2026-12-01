import bpy, math, os
from mathutils import Vector

BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.open_mainfile(filepath=BLEND)
print("=== OBJECT COUNT:", len(bpy.data.objects))

# 计算整体包围盒（世界坐标）
mins = Vector((1e9, 1e9, 1e9))
maxs = Vector((-1e9, -1e9, -1e9))
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        for i in range(3):
            mins[i] = min(mins[i], w[i]); maxs[i] = max(maxs[i], w[i])
center = (mins + maxs) / 2
size = maxs - mins
print("=== BBOX min:", tuple(round(v,3) for v in mins), "max:", tuple(round(v,3) for v in maxs))
print("=== SIZE:", tuple(round(v,3) for v in size))

# 光照
for name, loc, energy in [("K", (4,-4,6), 1200), ("F1", (-5,-3,4), 500), ("F2", (0,5,3), 400)]:
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = energy; ld.size = 5
    lo = bpy.data.objects.new(name, ld); bpy.context.collection.objects.link(lo)
    lo.location = loc
    lo.rotation_euler = (Vector(loc) - center).to_track_quat('Z', 'Y').to_euler() if False else (0,0,0)
    # 简单朝向：指向中心
    d = center - Vector(loc)
    lo.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()

world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
bpy.context.scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.06, 0.09, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.eevee.taa_render_samples = 24
scene.render.resolution_x = 1100
scene.render.resolution_y = 800
scene.render.film_transparent = False

# 相机
cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam_data.lens = 50

D = max(size) * 1.9

views = {
    "iso":   (center + Vector((D*0.75, -D*0.9, D*0.72)), None),
    "front": (center + Vector((0, -D*1.35, D*0.28)), None),
    "side":  (center + Vector((D*1.35, 0, D*0.28)), None),
    "top":   (center + Vector((0.001, -0.001, D*1.5)), None),
}
for name, (pos, _) in views.items():
    cam.location = pos
    d = center - pos
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(OUT, f"view_{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)

# 输出体积/位置异常的对象（可能的穿模检测基线）
print("=== OBJECT DUMP (name, dims, location) ===")
for o in meshes[:250]:
    print(f"{o.name}\t{tuple(round(v,3) for v in o.dimensions)}\t{tuple(round(v,3) for v in o.location)}")
