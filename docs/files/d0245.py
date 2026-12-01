import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend")
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

print("=== 带旋转的对象（斜插嫌疑）===")
for o in meshes:
    rx, ry, rz = [round(v * 57.2958, 2) for v in o.rotation_euler]
    if abs(rx) > 1 or abs(ry) > 1 or abs(rz) > 1:
        ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
        mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
        mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
        print(f"{o.name:14s} rot=({rx},{ry},{rz}) scale={tuple(round(s,2) for s in o.scale)} "
              f"min=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f}) max=({mx.x:.2f},{mx.y:.2f},{mx.z:.2f}) faces={len(o.data.polygons)}")

print("=== 细长杆件（任一维 < 3cm，且高度跨度大，穿过桌面）===")
for o in meshes:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    dx, dy, dz = mx.x-mn.x, mx.y-mn.y, mx.z-mn.z
    if dz > 0.25 and dx < 0.05 and dy < 0.05 and mn.z < 0.90 < mx.z:
        print(f"{o.name:14s} dim=({dx:.3f},{dy:.3f},{dz:.3f}) z={mn.z:.2f}~{mx.z:.2f} xy=({mn.x:.2f},{mn.y:.2f}) faces={len(o.data.polygons)}")

print("=== 重复对象细节 ===")
for name in ["GZTJXB.070", "GZTJXB.072", "GZTJXB.074", "GZTJXB.075", "GZTJXB.076", "GZTJXB.078", "GZTJXB.079"]:
    o = bpy.data.objects.get(name)
    if not o:
        print(name, "缺失"); continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    print(f"{name:12s} faces={len(o.data.polygons):5d} verts={len(o.data.vertices):5d} "
          f"min=({mn.x:.3f},{mn.y:.3f},{mn.z:.3f}) max=({mx.x:.3f},{mx.y:.3f},{mx.z:.3f}) "
          f"mat={o.data.materials[0].name if o.data.materials else 'none'}")

print("=== 大尺寸薄板（可能斜插/盖住桌面）===")
for o in meshes:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    dx, dy, dz = mx.x-mn.x, mx.y-mn.y, mx.z-mn.z
    area = dx * dy
    if area > 0.12 and dz < 0.06 and mn.z > 0.82:
        print(f"{o.name:14s} area={area:.3f} dim=({dx:.2f},{dy:.2f},{dz:.3f}) z={mn.z:.3f}~{mx.z:.3f} faces={len(o.data.polygons)}")
