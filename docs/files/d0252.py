import bpy
from mathutils import Vector
from bpy_extras.view3d_utils import region_2d_to_vector_3d
from mathutils import Vector
import math

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")
scene = bpy.context.scene

cam_data = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cam_data)
bpy.context.collection.objects.link(cam); scene.camera = cam; cam_data.lens = 42
pos = Vector((1.5, -1.15, 1.9)); tgt = Vector((0.55, -1.85, 1.0))
cam.location = pos
cam.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler()
bpy.context.view_layer.update()

deps = bpy.context.evaluated_depsgraph_get()
W, H = 1300, 900
cam_mtx = cam.matrix_world

# 相机视锥方向手工构造：从像素坐标生成射线
def ray_from_pixel(px, py):
    # 焦距换算
    sensor = cam_data.sensor_width
    f = cam_data.lens
    aspect = W / H
    x = (px / W - 0.5) * sensor / f
    y = -(py / H - 0.5) * sensor / aspect / f
    d_local = Vector((x, y, -1.0))
    d_world = (cam_mtx.to_3x3() @ d_local).normalized()
    return cam_mtx.translation, d_world

# 在左下区域网格采样
samples = []
for py in range(520, 700, 30):
    for px in range(220, 460, 30):
        samples.append((px, py))

hits = {}
for (px, py) in samples:
    origin, direction = ray_from_pixel(px, py)
    ok, loc, nrm, idx, obj, mtx = scene.ray_cast(deps, origin, direction)
    if ok and obj:
        hits.setdefault(obj.name, []).append((px, py, round(loc.z, 3)))

print("=== 左下区域命中的对象 ===")
for name, ps in sorted(hits.items(), key=lambda kv: -len(kv[1])):
    o = bpy.data.objects.get(name)
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    print(f"{name:14s} hits={len(ps):3d} bbox=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f})~({mx.x:.2f},{mx.y:.2f},{mx.z:.2f}) "
          f"dim=({mx.x-mn.x:.2f},{mx.y-mn.y:.2f},{mx.z-mn.z:.2f}) faces={len(o.data.polygons)} "
          f"mat={o.data.materials[0].name if o.data.materials else 'none'}")

print("=== 该区域所有对象（世界 XY 范围 0.0~0.6, -1.6~-0.8, z 0.8~1.2）===")
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    if mn.x < 0.6 and mx.x > 0.0 and mn.y < -0.8 and mx.y > -1.6 and mn.z < 1.2 and mx.z > 0.8:
        d = (mx.x-mn.x, mx.y-mn.y, mx.z-mn.z)
        if max(d) > 0.15:
            print(f"  {o.name:14s} dim=({d[0]:.2f},{d[1]:.2f},{d[2]:.2f}) bbox=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f}) faces={len(o.data.polygons)}")
