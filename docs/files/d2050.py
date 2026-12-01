"""按实测铰点重建六轴骨架 + 关节轴承套 + 取放动作
ABB IRB 1200-5/0.9：J1 底座回转（只绕竖直轴转），J2 肩部俯仰，J3 肘部俯仰，J5 腕部俯仰
"""
import bpy, math
from mathutils import Vector, Matrix

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_anim.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)
COL = bpy.context.collection

for o in list(bpy.data.objects):
    if o.name.startswith("RIG_") or o.name.startswith("关节_"):
        bpy.data.objects.remove(o, do_unlink=True)

# ================= 实测铰点（半径拟合得出） =================
C1 = Vector((0.4575, -0.992, 0.880))    # J1 回转轴（竖直）
P1 = Vector((0.4600, -1.0295, 1.2800))  # J2 肩部（下臂下端圆角 r=0.078 的圆心）
P2 = Vector((0.4600, -1.0295, 1.7225))  # J3 肘部（上臂顶端圆角的圆心）
P3 = Vector((0.4600, -1.4500, 1.7680))  # J5 腕部
L1 = P2.z - P1.z                        # 0.4425
L2 = P3.y - P2.y                        # -0.4205 -> 用绝对值
L2 = abs(L2)
print(f"=== 连杆: L1={L1:.4f}m L2={L2:.4f}m  总臂展={L1+L2:.4f}m (铭牌 0.9m 含腕部)")

LOC = {'J1': C1, 'J2': P1, 'J3': P2, 'J5': P3}
PARENT = {'J1': None, 'J2': 'J1', 'J3': 'J2', 'J5': 'J3'}
AXIS = {'J1': 'Z', 'J2': 'X', 'J3': 'X', 'J5': 'X'}


def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


CHAIN = [(P1, P2), (P2, P3), (P3, P3 + Vector((0, -0.16, 0)))]
groups = {'J1': [], 'J2': [], 'J3': [], 'J5': []}
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    n = o.name
    mn, mx = bbox(o)
    d = mx - mn
    c = (mn + mx) / 2

    if n.startswith("补_"):
        if not n.startswith("补_夹爪"):
            continue
    elif n.startswith(("安全光幕", "光幕夹")):
        continue
    else:
        if d.x > 0.55 or d.y > 0.55 or d.z > 0.95:      # 台面板/框架横梁
            continue
        if mn.z < 0.90 and math.hypot(c.x - C1.x, c.y - C1.y) > 0.28:  # 台面上的其他设备
            continue
        if min(seg_dist(c, a, b) for a, b in CHAIN) > 0.33:            # 离手臂链太远
            continue

    col_r = math.hypot(c.x - C1.x, c.y - C1.y)
    # J1 只包含底座回转柱（顶面 1.115），肩部壳体中心在 1.23 必须归 J2
    if col_r < 0.15 and mx.z < 1.19 and c.z < 1.17:
        groups['J1'].append(n)
        continue
    if c.z < 1.10:          # 台面高度上的东西不参与手臂
        continue
    if c.y < -1.435:
        groups['J5'].append(n)
        continue
    if c.z > 1.615:
        groups['J3'].append(n)
        continue
    dmin = min(seg_dist(c, a, b) for a, b in CHAIN)
    if dmin < 0.31:
        groups['J2'].append(n)

for k in ('J1', 'J2', 'J3', 'J5'):
    print(f"=== {k}: {len(groups[k])} 件")

# ================= 建立枢轴 =================
piv = {}
for name in ('J1', 'J2', 'J3', 'J5'):
    e = bpy.data.objects.new(f"RIG_{name}", None)
    COL.objects.link(e)
    e.empty_display_size = 0.05
    e.location = LOC[name]
    e.rotation_mode = 'XYZ'
    piv[name] = e
for name in ('J2', 'J3', 'J5'):
    p = PARENT[name]
    piv[name].parent = piv[p]
    piv[name].matrix_parent_inverse = Matrix.Translation(-LOC[p])
bpy.context.view_layer.update()


def bake_into(obj, gname):
    """把物体顶点改写成「相对枢轴」的坐标，子节点保持单位变换（规避 glTF 二次平移）"""
    P = LOC[gname]
    W = obj.matrix_world.copy()
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    obj.data.transform(Matrix.Translation(-P) @ W)
    obj.parent = piv[gname]
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.matrix_basis = Matrix.Identity(4)


for gname, names in groups.items():
    for n in names:
        bake_into(bpy.data.objects[n], gname)

# ================= 关节轴承套（转动时填补缝隙，与真实机器人一致） =================
mat_hub = bpy.data.materials.get("关节_轴承")
if not mat_hub:
    mat_hub = bpy.data.materials.new("关节_轴承")
    mat_hub.use_nodes = True
    b = mat_hub.node_tree.nodes.get("Principled BSDF")
    b.inputs['Base Color'].default_value = (0.62, 0.63, 0.65, 1)
    b.inputs['Metallic'].default_value = 0.75
    b.inputs['Roughness'].default_value = 0.38


def add_hub(name, center, radius, length, gname):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=length,
                                       location=center, rotation=(0, math.pi / 2, 0))
    ob = bpy.context.object
    ob.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    ob.data.materials.append(mat_hub)
    for p in ob.data.polygons:
        p.use_smooth = True
    bake_into(ob, gname)
    return ob


add_hub("关节_肩轴承", P1, 0.132, 0.208, 'J2')
add_hub("关节_肘轴承", P2, 0.074, 0.132, 'J3')
add_hub("关节_腕轴承", P3, 0.052, 0.108, 'J5')
# 肩部下方过渡颈圈（随 J1 回转，竖直，填住圆柱顶面与肩轴承之间）
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.118, depth=0.145,
                                    location=(C1.x, C1.y, 1.148))
ob = bpy.context.object
ob.name = "关节_颈部"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
ob.data.materials.append(mat_hub)
for p in ob.data.polygons:
    p.use_smooth = True
bake_into(ob, 'J1')
print("=== 关节套已生成 4 个")

# ================= 运动学 =================
# 约定：绕 X 轴正向旋转把「上」转向「前」（即 -Y 方向）。
# 上臂静止时竖直向上（P2-P1 = (0,0,L1)）
# 前臂静止时由肘部指向前方并微微上翘（P3-P2 = (0,-0.4205,0.0455)）→ 固定仰角 BETA
DF = P3.y - P2.y          # -0.4205
DU = P3.z - P2.z          # 0.0455
L2 = math.hypot(DF, DU)
BETA = math.atan2(DU, -DF)   # 前臂相对水平前向的固定上翘角


def fk(yaw, t2, t3):
    """返回腕点世界坐标"""
    phi = t2 + t3
    F = L1 * math.sin(t2) + L2 * math.cos(phi - BETA)
    U = L1 * math.cos(t2) - L2 * math.sin(phi - BETA)
    return (P1.x + F * math.sin(yaw), P1.y - F * math.cos(yaw), P1.z + U)


def ik(target):
    dx = target[0] - P1.x
    dy = target[1] - P1.y
    F = math.hypot(dx, dy)
    U = target[2] - P1.z
    yaw = math.atan2(dx, -dy) if F > 1e-6 else 0.0
    D = math.hypot(F, U)
    D = max(abs(L1 - L2) + 0.03, min(L1 + L2 - 0.004, D))
    cosk = max(-1.0, min(1.0, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2)))
    kappa = -math.acos(cosk)
    theta1 = math.atan2(U, F) - math.atan2(L2 * math.sin(kappa), L1 + L2 * math.cos(kappa))
    t2 = math.pi / 2 - theta1
    t3 = BETA - math.pi / 2 - kappa
    return yaw, t2, t3


def check(name, t):
    y_, a2, a3 = ik(t)
    g = fk(y_, a2, a3)
    print(f"=== IK {name:12s} 目标{tuple(round(v,3) for v in t)} yaw={math.degrees(y_):6.1f}° "
          f"θ2={math.degrees(a2):6.1f}° θ3={math.degrees(a3):6.1f}° | 实测{tuple(round(v,3) for v in g)} "
          f"误差{math.dist(g,t)*1000:.1f}mm")
    return y_, a2, a3


# 腕点轨迹（腕点=P3 所在高度，夹爪再向下 0.12m）
HOME = (0.460, -1.330, 1.620)
APPROACH = (0.760, -1.750, 1.400)
PICK = (0.760, -1.750, 1.230)
LIFT = (0.760, -1.750, 1.460)
TRANSFER = (0.160, -1.500, 1.430)
PLACE = (0.160, -1.500, 1.240)
LIFT2 = (0.160, -1.500, 1.410)

POSES = {}
for k, v in (('HOME', HOME), ('APPROACH', APPROACH), ('PICK', PICK), ('LIFT', LIFT),
             ('TRANSFER', TRANSFER), ('PLACE', PLACE), ('LIFT2', LIFT2)):
    POSES[k] = check(k, v)

# ================= 关键帧 =================
def key_pose(frame, pose, wrist_down=True):
    yaw, t2, t3 = POSES[pose] if isinstance(pose, str) else pose
    piv['J1'].rotation_euler = (0, 0, yaw)
    piv['J2'].rotation_euler = (t2, 0, 0)
    piv['J3'].rotation_euler = (t3, 0, 0)
    # 腕部补偿：夹爪静止时朝前，绕 X 转 +90° 即朝下；再抵消肩肘累计角，保证取放时爪口始终朝下
    t5 = (math.pi / 2 - (t2 + t3)) if wrist_down else 0.0
    piv['J5'].rotation_euler = (t5, 0, 0)
    for n in ('J1', 'J2', 'J3', 'J5'):
        piv[n].keyframe_insert("rotation_euler", frame=frame)


SEQ = [(1, 'HOME'), (26, 'APPROACH'), (40, 'PICK'), (52, 'LIFT'),
       (86, 'TRANSFER'), (104, 'PLACE'), (118, 'LIFT2'), (160, 'HOME'), (240, 'HOME')]
for f, p in SEQ:
    key_pose(f, p)

# 夹爪开合
fingers = [o for o in bpy.data.objects if o.name.startswith("补_夹爪_指") or o.name.startswith("补_夹爪_爪头")]
base_x = {o.name: o.location.x for o in fingers}
sign = {o.name: (1 if ("指1" in o.name or "爪头1" in o.name) else -1) for o in fingers}
for f, amt in ((1, 0.020), (40, 0.020), (46, 0.0), (104, 0.0), (112, 0.020), (240, 0.020)):
    for o in fingers:
        o.location.x = base_x[o.name] + sign[o.name] * amt
        o.keyframe_insert("location", frame=f)

# 挡料气缸配合
for i in range(3):
    rod = bpy.data.objects.get(f"补_挡料气缸{i}_杆")
    if not rod:
        continue
    y0 = rod.location.y
    for f, dy in ((1, 0.0), (40, 0.0), (48, 0.030), (100, 0.030), (112, 0.0), (240, 0.0)):
        rod.location.y = y0 + dy
        rod.keyframe_insert("location", frame=f)


# ================= 工件：皮带 → 夹持搬运 → 落入料槽 =================
sc = bpy.context.scene
for o in list(bpy.data.objects):
    if o.name.startswith("工件_"):
        bpy.data.objects.remove(o, do_unlink=True)

mat_wp = bpy.data.materials.get("工件_绿")
if not mat_wp:
    mat_wp = bpy.data.materials.new("工件_绿")
    mat_wp.use_nodes = True
    b = mat_wp.node_tree.nodes.get("Principled BSDF")
    b.inputs['Base Color'].default_value = (0.10, 0.55, 0.32, 1)
    b.inputs['Roughness'].default_value = 0.55
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.760, -1.750, 0.984))
wp = bpy.context.object
wp.name = "工件_绿块"
wp.scale = (0.048, 0.048, 0.048)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
wp.data.materials.append(mat_wp)
wp.rotation_mode = 'XYZ'

BELT_PT = Vector((0.760, -1.750, 0.984))
CHUTE_PT = Vector((0.160, -1.500, 0.940))
j5 = piv['J5']
TOOL_OFF = Vector((0.0, -0.245, 0.0))     # 两指之间的抓取点（枢轴局部 -Y）

start, close_f, open_f, end = 1, 44, 112, 240
for f in range(1, 241):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    M = j5.matrix_world.copy()
    grasp = M @ TOOL_OFF
    if f <= 40:
        pos = BELT_PT.copy()
    elif f <= close_f:
        t = (f - 40) / (close_f - 40)
        pos = BELT_PT.lerp(grasp, t)
    elif f <= open_f:
        pos = grasp.copy()
    elif f <= open_f + 8:
        t = (f - open_f) / 8.0
        pos = grasp.lerp(CHUTE_PT, t)
    else:
        pos = CHUTE_PT.copy()
    wp.location = pos
    wp.keyframe_insert("location", frame=f)
print("=== 工件关键帧完成")

sc = bpy.context.scene
sc.frame_start = 1
sc.frame_end = 240
sc.render.fps = 24

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_apply=True,
                          export_materials='EXPORT', export_yup=True,
                          export_animations=True, export_animation_mode='SCENE',
                          export_frame_range=True, export_force_sampling=True)
print("=== 导出:", OUT_GLB)
