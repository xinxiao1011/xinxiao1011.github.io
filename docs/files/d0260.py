import bpy, json
from mathutils import Vector

ANIM = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
ORIG = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"

bpy.ops.wm.open_mainfile(filepath=ANIM)
names = []
for o in bpy.data.objects:
    if o.type == 'EMPTY' and o.name.startswith("RIG_"):
        for c in o.children:
            if c.type == 'MESH':
                names.append(c.name)
names = sorted(set(names))
print("=== 骨架下的网格件:", len(names))
print("  补件:", len([n for n in names if n.startswith("补_")]))
print("  原始:", [n for n in names if not n.startswith("补_")])

bpy.ops.wm.open_mainfile(filepath=ORIG)
tot_v = tot_p = 0
missing = []
maxv = 0
for n in names:
    o = bpy.data.objects.get(n)
    if not o:
        missing.append(n)
        continue
    tot_v += len(o.data.vertices)
    tot_p += len(o.data.polygons)
    maxv = max(maxv, len(o.data.vertices))
print(f"=== 原件中这 {len(names)-len(missing)} 件: 顶点 {tot_v}, 面 {tot_p}, 单件最多 {maxv}")
print("  缺失:", missing)
# 是否有未应用的旋转/缩放
rot = [n for n in names if n in bpy.data.objects and bpy.data.objects[n].rotation_euler[:] != (0, 0, 0)]
scl = [n for n in names if n in bpy.data.objects and bpy.data.objects[n].scale[:] != (1, 1, 1)]
print(f"=== 带旋转的对象 {len(rot)} 件, 例 {rot[:3]}  旋转值 {bpy.data.objects[rot[0]].rotation_euler[:] if rot else None}")
print(f"=== 带缩放的对象 {len(scl)} 件, 例 {scl[:3]}  缩放值 {bpy.data.objects[scl[0]].scale[:] if scl else None}")
