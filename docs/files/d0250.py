import bpy
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
bpy.context.scene.frame_set(1)
bpy.context.view_layer.update()

def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx

# 各材质主色
mcol = {}
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            c = n.inputs["Base Color"].default_value
            mcol[m.name] = (c[0], c[1], c[2])
            break

print("=== 绿色/彩色材质")
for m, c in mcol.items():
    if c[1] > 0.3 and c[0] < 0.45 and c[2] < 0.45:
        users = [o.name for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and any(mm.name == m for mm in o.data.materials)]
        print(f"  {m:14s} rgb=({c[0]:.2f},{c[1]:.2f},{c[2]:.2f}) -> {users[:8]}")

print("=== 全部原件（按 y 排序，只看台面上方 0.86<z<1.0 的底面积）")
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "RIG_", "工件_", "关节_")):
        continue
    mn, mx = bbox(o)
    c = (mn + mx) / 2
    d = mx - mn
    if mn.z < 1.0 and mx.z > 0.86 and d.x < 0.6 and d.y < 0.6:
        rows.append((o.name, c, d, mn.z, mx.z, len(o.data.vertices)))
rows.sort(key=lambda r: (-r[1].y, r[1].x))
for n, c, d, z0, z1, nv in rows:
    print(f"  {n:14s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) z=({z0:.3f},{z1:.3f}) v={nv}")
