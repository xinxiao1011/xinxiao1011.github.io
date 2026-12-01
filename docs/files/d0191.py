import bpy, bmesh, math, os
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
FIXED = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"

bpy.ops.wm.open_mainfile(filepath=SRC)
scene = bpy.context.scene
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
TABLE_Z = 0.881

bpy.ops.object.select_all(action='DESELECT')
print("=== 1) 烘焙变换（消除 0.001 缩放与 9° 旋转带来的精度抖动）")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
bpy.ops.object.select_all(action='DESELECT')
print("    done")

print("=== 2) 清理重复顶点 + 重算法线")
cleaned = 0
for o in meshes:
    me = o.data
    bm = bmesh.new(); bm.from_mesh(me)
    before = len(bm.verts)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00025)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    me.update()
    cleaned += before - len(me.vertices)
print("    移除重复顶点:", cleaned)

print("=== 3) 按角度平滑着色（30°）——曲面圆滑、棱边保持锐利")
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
done = False
for op in ('shade_auto_smooth', 'shade_smooth_by_angle'):
    if hasattr(bpy.ops.object, op):
        try:
            getattr(bpy.ops.object, op)(angle=math.radians(30))
            print("    使用:", op); done = True; break
        except Exception as e:
            print("    ", op, "失败:", e)
if not done:
    bpy.ops.object.shade_smooth()
    print("    回退: shade_smooth")
bpy.ops.object.select_all(action='DESELECT')

print("=== 4) 修正陷入台面的夹具（抬到台面齐平）")
raised = 0
for o in meshes:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    dx, dy, dz = mx.x-mn.x, mx.y-mn.y, mx.z-mn.z
    sink = TABLE_Z - mn.z
    if 0.0015 < sink < 0.013 and max(dx, dy) < 0.35 and dz < 0.45 and mx.z > TABLE_Z + 0.01:
        o.location.z += sink
        raised += 1
        print(f"    抬高 {sink*1000:5.1f}mm  {o.name}")
print("    合计:", raised)

print("=== 5) 删除完全重合的微重复件")
seen = {}
removed = 0
for o in list(meshes):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    d = Vector(((mx-mn).x, (mx-mn).y, (mx-mn).z))
    if max(d) > 0.004:
        continue
    key = (round(mn.x, 4), round(mn.y, 4), round(mn.z, 4), len(o.data.polygons))
    if key in seen:
        bpy.data.objects.remove(o, do_unlink=True)
        removed += 1
    else:
        seen[key] = o.name
print("    删除:", removed)

bpy.ops.wm.save_as_mainfile(filepath=FIXED)
print("=== 已保存修整版:", FIXED)
print("=== 剩余网格对象:", len([o for o in bpy.data.objects if o.type == 'MESH']))
