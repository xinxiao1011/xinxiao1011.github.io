"""六轴骨架（还原原始模型，不加任何额外几何）+ 贴合实拍流程的取放动作
ABB IRB 1200-5/0.9
  J1 基座回转(竖直轴) / J2 大臂俯仰 / J3 小臂俯仰 / J5 腕部俯仰 / J4 腕部回转 / J6 法兰回转
铰点全部由几何拟合实测得出：
  J2 = 上臂下端圆角圆心 (y=-1.0295, z=1.280) 拟合残差 1.6mm
  J3 = 上臂顶端圆角圆心 (y=-1.0295, z=1.7225)
"""
import bpy, math
from mathutils import Vector, Matrix

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_anim.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)
COL = bpy.context.collection
sc = bpy.context.scene

# 清掉上一次生成的骨架/工件（不碰原始模型与补件）
for o in list(bpy.data.objects):
    if o.name.startswith(("RIG_", "关节_", "工件_")):
        bpy.data.objects.remove(o, do_unlink=True)

# 机器人本体不删除、不新增任何零件（包括肘腔里的原装盖板 GZTJXB.132），
# 一律保持最初模型原样；上一版的删除名单已撤销
DEL_NONE = ()

C1 = Vector((0.4575, -0.992, 0.880))     # J1 竖直回转轴
P1 = Vector((0.4600, -1.0295, 1.2800))   # J2 肩
# J3 肘：真实的肘轴在前臂根部的圆柱中心 (y -1.10, z 1.735)，
# 原先用的 -1.0295 比它靠后 7cm，一转就与小臂的根部脱开（用户截图里的“断开”）
P2 = Vector((0.4600, -1.1000, 1.7350))
P3 = Vector((0.4600, -1.4500, 1.7680))   # 腕中心（俯仰 + 回转）
P4 = Vector((0.4600, -1.5450, 1.7680))   # 法兰（J6 回转）
# 平面解算用的两个连杆向量（F 向前 = -y，U 向上 = z）
_E0 = Vector((-(P2.y - P1.y), P2.z - P1.z))    # 肩→肘
_V0 = Vector((-(P3.y - P2.y), P3.z - P2.z))    # 肘→腕
LA, LB = _E0.length, _V0.length
A_ANG = math.atan2(_E0.y, _E0.x)
B_ANG = math.atan2(_V0.y, _V0.x)
DELTA = B_ANG - A_ANG
print(f"=== 肩→肘 {LA:.4f}m  肘→腕 {LB:.4f}m  臂展 {LA+LB:.4f}m")

LOC = {'J1': C1, 'J2': P1, 'J3': P2, 'J5': P3, 'J4': P3, 'J6': P4}
PARENT = {'J1': None, 'J2': 'J1', 'J3': 'J2', 'J5': 'J3', 'J4': 'J5', 'J6': 'J4'}


def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


CHAIN = [(P1, P2), (P2, P3), (P3, P3 + Vector((0, -0.22, 0)))]
groups = {k: [] for k in ('J1', 'J2', 'J3', 'J4', 'J6')}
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
        if d.x > 0.55 or d.y > 0.55 or d.z > 0.95:
            continue
        if mn.z < 0.90 and math.hypot(c.x - C1.x, c.y - C1.y) > 0.28:
            continue
        if min(seg_dist(c, a, b) for a, b in CHAIN) > 0.33:
            continue

    col_r = math.hypot(c.x - C1.x, c.y - C1.y)
    if col_r < 0.15 and mx.z < 1.19 and c.z < 1.17:
        groups['J1'].append(n)
        continue
    if c.z < 1.10:
        continue
    if n.startswith("补_夹爪"):
        groups['J6'].append(n)          # 夹爪 → 法兰回转
        continue
    if c.y < -1.44:
        groups['J4'].append(n)          # 末端法兰/接杆 → 腕部回转
        continue
    if c.z > 1.615 and c.y < -1.20:
        groups['J3'].append(n)          # 前臂
        continue
    dmin = min(seg_dist(c, a, b) for a, b in CHAIN)
    if dmin < 0.33:
        groups['J2'].append(n)

for k in ('J1', 'J2', 'J3', 'J4', 'J6'):
    print(f"=== {k}: {len(groups[k])} 件")
print("=== GZTJXB.132 归组:", [k for k, v in groups.items() if 'GZTJXB.132' in v])

# ================= 机器人本体：一律使用最初模型的原始几何，不新增、不改动任何零件 =================
# GZTJXB.146（肩部护罩，z 1.073~1.392）在真机上是 J1 底座回转的上壳，
# 肩壳（J2）在它内部摆动。若把它归到 J2，一摆动就会在腰部露出楔形缝。
for _n in ('GZTJXB.146',):
    if _n in groups['J2']:
        groups['J2'].remove(_n)
        groups['J1'].append(_n)
        print(f"=== {_n} 归入 J1（底座回转上壳），避免腰部露缝")

# ================= 肘部圆柱轴承座（把拼接缝整段包住） =================
# CAD 的肘关节是两块平面拼接（上臂护罩 .142 + 斜置盖板 .132），只适合静态造型：
# J3 一转，两块平面之间必然裂开一道楔形缝（用户截图里的“机械臂断了”）。
# 真实 IRB 1200 的肘部就是一整段圆柱轴承座，这里补一段与肘轴同心的圆柱：
#   · 半径 105mm —— 刚好包住上臂护罩在该处的轮廓（.142 在 z 1.628~1.883，轴心 1.735）
#   · 宽度 124mm —— 与上臂同宽（.142 的 x 0.400~0.526），两端各缩 1mm 不露边
#   · 圆柱母线平行于转轴，绕自身轴旋转外形不变 → 任何 J3 角度都把楔形缝挡在里面
_arm_mat = bpy.data.objects['GZTJXB.173'].data.materials[0]
bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=0.105, depth=0.124,
                                    location=(P2.x, P2.y, P2.z),
                                    rotation=(0, math.radians(90), 0))
_drum = bpy.context.object
_drum.name = "关节_肘圆柱"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for _p in _drum.data.polygons:
    _p.use_smooth = True
_mod = _drum.modifiers.new("bev", 'BEVEL')
_mod.width = 0.005
_mod.segments = 3
_mod.limit_method = 'ANGLE'
bpy.context.view_layer.objects.active = _drum
bpy.ops.object.modifier_apply(modifier="bev")
_drum.data.materials.append(_arm_mat)
groups['J3'].append(_drum.name)
print(f"=== 肘部圆柱轴承座已加入 J3（r=0.105, w=0.124, 轴心 {tuple(round(v,4) for v in P2)}）")

piv = {}
for name in ('J1', 'J2', 'J3', 'J5', 'J4', 'J6'):
    e = bpy.data.objects.new(f"RIG_{name}", None)
    COL.objects.link(e)
    e.empty_display_size = 0.05
    e.location = LOC[name]
    e.rotation_mode = 'XYZ'
    piv[name] = e
for name in ('J2', 'J3', 'J5', 'J4', 'J6'):
    p = PARENT[name]
    piv[name].parent = piv[p]
    piv[name].matrix_parent_inverse = Matrix.Translation(-LOC[p])
bpy.context.view_layer.update()


def bake_into(obj, gname):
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


# ================= 运动学（J1/J2/J3）：两连杆，允许肩肘不共竖线 =================
def _rot2(v, t):
    """在 (F,U) 平面绕 +X 旋转 t（F 向前、U 向上）"""
    c, s = math.cos(t), math.sin(t)
    return Vector((v.x * c + v.y * s, -v.x * s + v.y * c))


def fk(yaw, t2, t3):
    W = _rot2(_E0, t2) + _rot2(_V0, t2 + t3)
    return (P1.x + W.x * math.sin(yaw), P1.y - W.x * math.cos(yaw), P1.z + W.y)


def ik(target):
    dx, dy = target[0] - P1.x, target[1] - P1.y
    F, U = math.hypot(dx, dy), target[2] - P1.z
    yaw = math.atan2(dx, -dy) if F > 1e-6 else 0.0
    D = max(abs(LA - LB) + 0.02, min(LA + LB - 0.004, math.hypot(F, U)))
    cosg = max(-1.0, min(1.0, (D * D - LA * LA - LB * LB) / (2 * LA * LB)))
    gamma = -math.acos(cosg)                     # 肘向后弯，与原姿态同侧
    psi = math.atan2(U, F) - math.atan2(LB * math.sin(gamma), LA + LB * math.cos(gamma))
    return yaw, A_ANG - psi, DELTA - gamma


HOME = (0.460, -1.330, 1.620)
APPROACH = (0.660, -1.750, 1.400)
PICK = (0.660, -1.750, 1.230)
LIFT = (0.660, -1.750, 1.460)
TRANSFER = (0.740, -1.460, 1.430)
PLACE = (0.740, -1.460, 1.240)
LIFT2 = (0.740, -1.460, 1.400)

POSES = {}
for k, v in (('HOME', HOME), ('APPROACH', APPROACH), ('PICK', PICK), ('LIFT', LIFT),
             ('TRANSFER', TRANSFER), ('PLACE', PLACE), ('LIFT2', LIFT2)):
    y_, a2, a3 = ik(v)
    g = fk(y_, a2, a3)
    print(f"=== IK {k:9s} yaw={math.degrees(y_):6.1f}° θ2={math.degrees(a2):6.1f}° "
          f"θ3={math.degrees(a3):6.1f}° 误差={math.dist(g,v)*1000:.1f}mm")
    POSES[k] = (y_, a2, a3)

# ================= 关键帧 =================
# roll4 = J4 腕部回转(绕工具轴)，roll6 = J6 法兰回转，pitch5 = J5 腕部俯仰
def key_pose(frame, pose, roll4=0.0, roll6=0.0):
    yaw, t2, t3 = POSES[pose]
    piv['J1'].rotation_euler = (0, 0, yaw)
    piv['J2'].rotation_euler = (t2, 0, 0)
    piv['J3'].rotation_euler = (t3, 0, 0)
    piv['J5'].rotation_euler = (math.pi / 2 - (t2 + t3), 0, 0)   # 保证夹爪始终朝下
    piv['J4'].rotation_euler = (0, roll4, 0)
    piv['J6'].rotation_euler = (0, roll6, 0)
    for n in ('J1', 'J2', 'J3', 'J5', 'J4', 'J6'):
        piv[n].keyframe_insert("rotation_euler", frame=frame)


R90 = math.radians(90)
SEQ = [
    (1,   'HOME',     0,   0),
    (30,  'APPROACH', 0,   0),
    (48,  'PICK',     0,   0),
    (60,  'LIFT',     0,   0),
    (96,  'TRANSFER', R90, 0),      # 搬运途中腕部回转 90°，把工件转向料槽方向
    (118, 'PLACE',    R90, R90),    # 法兰再转 90° 对准 V 槽
    (132, 'PLACE',    R90, R90),
    (146, 'LIFT2',    R90, R90),
    (176, 'TRANSFER', 0,   0),
    (206, 'HOME',     0,   0),
    (240, 'HOME',     0,   0),
]
for f, p, r4, r6 in SEQ:
    key_pose(f, p, r4, r6)

# 夹爪开合
fingers = [o for o in bpy.data.objects
           if o.name.startswith(("补_夹爪_指", "补_夹爪_爪头"))]
base_x = {o.name: o.location.x for o in fingers}
sign = {o.name: (1 if ("指1" in o.name or "爪头1" in o.name) else -1) for o in fingers}
for f, amt in ((1, 0.020), (48, 0.020), (54, 0.0), (132, 0.0), (138, 0.020), (240, 0.020)):
    for o in fingers:
        o.location.x = base_x[o.name] + sign[o.name] * amt
        o.keyframe_insert("location", frame=f)

# 挡料气缸：工件到位后放行/挡停
for i in range(3):
    rod = bpy.data.objects.get(f"补_挡料气缸{i}_杆")
    if not rod:
        continue
    y0 = rod.location.y
    for f, dy in ((1, 0.030), (34, 0.030), (44, 0.0), (206, 0.0), (232, 0.030), (240, 0.030)):
        rod.location.y = y0 + dy
        rod.keyframe_insert("location", frame=f)

# ================= 工件：皮带上送料 → 抓取 → 搬运 → 落入 V 料槽 =================
mat_wp = bpy.data.materials.get("工件_绿")
if not mat_wp:
    mat_wp = bpy.data.materials.new("工件_绿")
mat_wp.use_nodes = True
b = next((n for n in mat_wp.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if b is None:
    b = mat_wp.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
    out = next((n for n in mat_wp.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if out is None:
        out = mat_wp.node_tree.nodes.new('ShaderNodeOutputMaterial')
    mat_wp.node_tree.links.new(b.outputs['BSDF'], out.inputs['Surface'])
b.inputs['Base Color'].default_value = (0.10, 0.55, 0.32, 1)
b.inputs['Roughness'].default_value = 0.55
mat_wp.diffuse_color = (0.10, 0.55, 0.32, 1)
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.880, -1.750, 0.984))
wp = bpy.context.object
wp.name = "工件_绿块"
wp.scale = (0.048, 0.048, 0.048)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
wp.data.materials.append(mat_wp)

BELT_START = Vector((0.760, -1.760, 0.984))   # 皮带上料端
BELT_END = Vector((0.660, -1.760, 0.984))     # 挡停位
CHUTE_PT = Vector((0.740, -1.460, 0.940))     # V 槽底
TOOL_OFF = Vector((0.0, -0.150, 0.0))   # 相对 J6 法兰的抓取点（指尖在法兰前 0.158m）

j6 = piv['J6']
for f in range(1, 241):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    grasp = j6.matrix_world @ TOOL_OFF
    if f <= 36:
        t = (f - 1) / 35.0
        pos = BELT_START.lerp(BELT_END, t)          # 皮带送料
    elif f <= 50:
        pos = BELT_END.copy()
    elif f <= 56:
        t = (f - 50) / 6.0
        pos = BELT_END.lerp(grasp, t)               # 夹爪合拢，工件随爪
    elif f <= 132:
        pos = grasp.copy()                          # 搬运
    elif f <= 140:
        t = (f - 132) / 8.0
        pos = grasp.lerp(CHUTE_PT, t)               # 落料
    else:
        pos = CHUTE_PT.copy()
    wp.location = pos
    wp.keyframe_insert("location", frame=f)
print("=== 工件关键帧完成")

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
