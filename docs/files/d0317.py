import bpy, math, os
from mathutils import Vector

BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=BLEND)

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.curvature_ridge_factor = 1.0
sh.curvature_valley_factor = 1.0
sc.render.resolution_x = 1280
sc.render.resolution_y = 820
sc.render.film_transparent = False
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.28, 0.30, 0.33)

# 收集可见网格包围盒
objs = [o for o in bpy.data.objects if o.type == 'MESH' and not o.hide_render]
pts = []
for o in objs:
    for c in o.bound_box:
        pts.append(o.matrix_world @ Vector(c))
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
ctr = (mn + mx) / 2
print(f"=== BBOX min=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f}) max=({mx.x:.2f},{mx.y:.2f},{mx.z:.2f})")

cam_data = bpy.data.cameras.new("QC")
cam = bpy.data.objects.new("QC", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam
cam_data.lens = 52


def look_at(obj, target):
    d = target - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def shoot(name, pos, target, lens=52):
    cam.location = Vector(pos)
    cam_data.lens = lens
    look_at(cam, Vector(target))
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)


r = max(mx.x - mn.x, mx.y - mn.y, mx.z - mn.z) * 0.5
# 整体三视角
shoot("v2_iso",   (ctr.x + 2.4, ctr.y - 2.6, ctr.z + 1.9), ctr)
shoot("v2_front", (ctr.x, ctr.y - 3.4, ctr.z + 0.35), (ctr.x, ctr.y, ctr.z - 0.1), 60)
shoot("v2_top",   (ctr.x + 0.02, ctr.y - 0.05, mx.z + 2.6), (ctr.x, ctr.y, ctr.z), 40)
shoot("v2_side",  (ctr.x + 3.2, ctr.y - 0.3, ctr.z + 0.6), (ctr.x, ctr.y, ctr.z - 0.1), 60)
# 局部：传送带+夹爪区
shoot("v2_belt",  (ctr.x + 0.9, ctr.y - 1.35, ctr.z + 0.85), (0.6, -0.5, 1.0), 62)
# 局部：前部料槽/按键区
shoot("v2_front_zone", (ctr.x + 0.6, ctr.y - 1.6, ctr.z + 0.75), (0.75, -1.25, 0.95), 58)
# 右侧 HMI/三色灯
shoot("v2_right", (ctr.x + 1.7, ctr.y - 1.1, ctr.z + 0.7), (0.95, -1.0, 0.98), 58)
print("=== DONE")
