"""把机器人本体（六轴机械臂 66 件）还原成最初模型的原始网格
- 网格数据 100% 取自 D:\\WorkBuddy\\芯片\\工作台机械臂实验动作.blend（原始文件，未动过）
- 只做必需的坐标系对齐：apply rotation/scale（原件是 90° 旋转 + 0.001 缩放导入的 CAD）
- 不做 remove_doubles、不抬件、不改任何形状
"""
import bpy, math
from mathutils import Vector

ANIM = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
ORIG = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
FIX = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"

# ---------- 1) 从动画版读出机器人本体名单（骨架下挂的、非补件的件） ----------
bpy.ops.wm.open_mainfile(filepath=ANIM)
ROBOT = set()
for o in bpy.data.objects:
    if o.type == 'EMPTY' and o.name.startswith("RIG_"):
        for c in o.children:
            if c.type == 'MESH' and not c.name.startswith("补_"):
                ROBOT.add(c.name)
ROBOT = sorted(ROBOT)
print(f"=== 机器人本体 {len(ROBOT)} 件")

# ---------- 2) 从原件记录世界矩阵/材质/平滑设置 ----------
bpy.ops.wm.open_mainfile(filepath=ORIG)
REC = {}
for n in ROBOT:
    o = bpy.data.objects.get(n)
    if o is None:
        print("  !! 原件缺:", n)
        continue
    REC[n] = {
        "mw": o.matrix_world.copy(),
        "mats": [ms.material.name if ms.material else None for ms in o.material_slots],
        "smooth": [p.use_smooth for p in o.data.polygons],
        "mods": len(o.modifiers),
    }
print(f"=== 已记录 {len(REC)} 件；带修改器的:",
      sum(1 for v in REC.values() if v["mods"]), "件")

# ---------- 3) 打开修整版，删掉现有机器人件，再 append 原件 ----------
bpy.ops.wm.open_mainfile(filepath=FIX)
for n in ROBOT:
    o = bpy.data.objects.get(n)
    if o is not None:
        bpy.data.objects.remove(o, do_unlink=True)

bpy.ops.wm.append(directory=ORIG + r"\Object" + "\\",
                  files=[{"name": n} for n in ROBOT], do_reuse_local_id=True)
print("=== append 完成，当前对象数:", len(bpy.data.objects))

# ---------- 4) 归位世界矩阵 + 材质复用 + 平滑标记 ----------
missing = [n for n in ROBOT if n not in bpy.data.objects]
if missing:
    print("  !! append 后缺:", missing)

newobjs = []
for n in ROBOT:
    o = bpy.data.objects.get(n)
    if o is None:
        continue
    o.parent = None
    o.matrix_world = REC[n]["mw"]
    # 材质名去 .001 复用原材质
    for slot, mname in zip(o.material_slots, REC[n]["mats"]):
        if mname in bpy.data.materials and slot.material is not None and slot.material.name != mname:
            slot.material = bpy.data.materials[mname]
    newobjs.append(o)

bpy.context.view_layer.update()

# ---------- 5) 坐标系对齐：只 apply 旋转与缩放（与全场景一致，不改形状） ----------
bpy.ops.object.select_all(action='DESELECT')
for o in newobjs:
    if o.data.users > 1:
        o.data = o.data.copy()
    o.select_set(True)
bpy.context.view_layer.objects.active = newobjs[0]
bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
print("=== 坐标系对齐完成")

# ---------- 6) 平滑着色（只改法线，不改几何） ----------
bpy.ops.object.select_all(action='DESELECT')
for o in newobjs:
    o.select_set(True)
bpy.context.view_layer.objects.active = newobjs[0]
bpy.ops.object.shade_auto_smooth(angle=math.radians(30))
bpy.ops.object.select_all(action='DESELECT')

tv = sum(len(o.data.vertices) for o in newobjs)
tp = sum(len(o.data.polygons) for o in newobjs)
print(f"=== 机器人本体还原: {len(newobjs)} 件 / 顶点 {tv} / 面 {tp}")

bpy.ops.wm.save_as_mainfile(filepath=FIX)
print("=== 已保存:", FIX)
