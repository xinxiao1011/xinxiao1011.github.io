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

print("=== 平板类（正方形/矮扁）原件")
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "RIG_", "工件_", "关节_")):
        continue
    mn, mx = bbox(o)
    c = (mn + mx) / 2
    d = mx - mn
    if 0.10 < d.x < 0.30 and 0.10 < d.y < 0.30 and d.z < 0.08 and abs(d.x - d.y) < 0.06:
        mats = ",".join(m.name for m in o.data.materials) if o.data.materials else "-"
        print(f"{o.name:30s} c=({c.x:+.3f},{c.y:+.3f},{c.z:+.3f}) d=({d.x:.3f},{d.y:.3f},{d.z:.3f}) mat={mats}")

print("=== 红色/橙色材质对象")
for m in bpy.data.materials:
    b = None
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                b = n.inputs["Base Color"].default_value
                break
    if not b:
        continue
    if b[0] > 0.35 and b[1] < 0.45 and b[2] < 0.35:
        users = [o.name for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and any(mm == m for mm in o.data.materials)]
        print(f"  {m.name:24s} rgb=({b[0]:.2f},{b[1]:.2f},{b[2]:.2f}) 件数={len(users)} -> {users[:6]}")
