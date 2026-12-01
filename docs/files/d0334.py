"""基于 SW 新模型（STL 拆块）重建六轴骨架 + 抓取动画
坐标系：新模型原始坐标（台面 z=0.708，地面 z≈0）

轴位由圆柱面霍夫拟合实测：
  J1 基座回转 (x 0.4555, y -0.982)  竖直
  J2 肩       (0.457, -1.037, 1.036)  沿 x
  J3 肘       (0.457, -1.037, 1.559)  沿 x   两独立零件拟合一致 r≈0.071
  J5 腕       (0.457, -1.450, 1.600)  沿 x
  J6 法兰     (0.457, -1.571, 1.600)  沿 y
"""
import bpy, math
from mathutils import Vector, Matrix

SRC = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.blend"
OLD = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT_BLEND = r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend"
OUT_GLB = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench_stl.glb"
DZ = -0.1726          # 旧补件整体下移，与新模型台面（0.708）对齐

bpy.ops.wm.open_mainfile(filepath=SRC)
COL = bpy.context.collection
sc = bpy.context.scene

# ---------- 1. 清掉 42 个位置错乱的零件级 STL ----------
for o in list(bpy.data.objects):
    if o.type == 'MESH' and not o.name.startswith("BLK"):
        bpy.data.objects.remove(o, do_unlink=True)
print("=== 保留块数", len([o for o in bpy.data.objects if o.type == 'MESH']))

# ---------- 2. 追加要保留的旧补件 ----------
KEEP = ("补_加热台", "补_控制器", "补_三色灯", "补_夹爪", "补_气动台", "补_立柱",
        "补_传送带_梁前", "补_工件")
with bpy.data.libraries.load(OLD, link=False) as (src, dst):
    dst.objects = [n for n in src.objects if n.startswith(KEEP + ("RIG_J",))]
added = [o for o in dst.objects if o and o.type == 'MESH']
rigs = [o for o in dst.objects if o and o.type == 'EMPTY']
for o in added + rigs:
    COL.objects.link(o)
bpy.context.view_layer.update()
print("=== 追加补件", len(added), " 骨架空物体", len(rigs))

# 夹爪已被烘焙到旧 J6 的局部坐标（data 顶点=零位世界坐标-P4_old），
# 直接平移 data 到新法兰即可，不能走 matrix_world（会带上旧骨架 90° 腕部旋转）
OLD_P4 = Vector((0.4600, -1.5450, 1.7680))
for o in added:
    if o.name.startswith("补_夹爪"):
        continue
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
    _dz = DZ - 0.035 if o.name.startswith("补_立柱") else DZ
    o.matrix_world = Matrix.Translation((0, 0, _dz)) @ o.matrix_world
for o in rigs:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.context.view_layer.update()

# ---------- 3. 轴位 ----------
C1 = Vector((0.4555, -0.9820, 0.7120))   # J1 竖直轴
P1 = Vector((0.4570, -1.0370, 1.0360))   # J2
P2 = Vector((0.4570, -1.0370, 1.5590))   # J3
P3 = Vector((0.4570, -1.4500, 1.6000))   # J5 腕
P4 = Vector((0.4570, -1.5710, 1.6000))   # J6 法兰
_E0 = Vector((-(P2.y - P1.y), P2.z - P1.z))     # 肩→肘 (F,U)
_V0 = Vector((-(P3.y - P2.y), P3.z - P2.z))     # 肘→腕
LA, LB = _E0.length, _V0.length
A_ANG = math.atan2(_E0.y, _E0.x)
B_ANG = math.atan2(_V0.y, _V0.x)
DELTA = B_ANG - A_ANG
print(f"=== 肩→肘 {LA:.4f}  肘→腕 {LB:.4f}  臂展 {LA+LB:.4f}  A={math.degrees(A_ANG):.1f}° B={math.degrees(B_ANG):.1f}°")

LOC = {'J1': C1, 'J2': P1, 'J3': P2, 'J5': P3, 'J4': P3, 'J6': P4}
PARENT = {'J1': None, 'J2': 'J1', 'J3': 'J2', 'J5': 'J3', 'J4': 'J5', 'J6': 'J4'}

# ---------- 4. 机械臂分件（逐块核定） ----------
ARM = {
    'J1': ['BLK007'],
    'J2': ['BLK004', 'BLK005', 'BLK116', 'BLK128', 'BLK135', 'BLK157', 'BLK158',
           'BLK160', 'BLK161', 'BLK169', 'BLK211', 'BLK212', 'BLK213', 'BLK214', 'BLK215'],
    'J3': ['BLK011', 'BLK006', 'BLK023', 'BLK093', 'BLK139', 'BLK141', 'BLK190',
           'BLK143', 'BLK144', 'BLK149', 'BLK150', 'BLK166', 'BLK167', 'BLK192',
           'BLK199', 'BLK204', 'BLK205', 'BLK206', 'BLK208',
           'BLK145', 'BLK146', 'BLK147', 'BLK148', 'BLK152', 'BLK153', 'BLK154',
           'BLK155', 'BLK162', 'BLK163', 'BLK164', 'BLK165', 'BLK174',
           'BLK193', 'BLK194', 'BLK195', 'BLK196', 'BLK197', 'BLK198',
           'BLK200', 'BLK201', 'BLK202', 'BLK209', 'BLK210'],
    'J5': ['BLK008'],
    'J6': ['BLK019', 'BLK048', 'BLK049', 'BLK050', 'BLK051', 'BLK071'],
}
groups = {k: [] for k in ('J1', 'J2', 'J3', 'J4', 'J6')}
for g, names in ARM.items():
    key = 'J4' if g == 'J5' else g          # 腕部并入 J4 组（同一枢轴，符号见下）
    for n in names:
        if bpy.data.objects.get(n):
            groups[key].append(n)
for o in added:
    if o.name.startswith("补_夹爪"):
        groups['J6'].append(o.name)
# 其余补件不挂骨架，保持静态
for k in groups:
    print("===", k, len(groups[k]), "件")

# ---------- 5. 材质 ----------
def mat(name, rgb, rough=0.5, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b:
        b.inputs["Base Color"].default_value = (*rgb, 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
    m.diffuse_color = (*rgb, 1)
    return m


M_ARM = mat("新_机械臂白", (0.855, 0.860, 0.855), 0.42)
M_STEEL = mat("新_结构铝", (0.640, 0.655, 0.670), 0.46, 0.35)
M_CAB = mat("新_柜体深灰", (0.170, 0.185, 0.205), 0.60)

for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if o.name.startswith("补_"):
        continue
    mn = Vector((min((o.matrix_world @ Vector(c)).x for c in o.bound_box),
                 min((o.matrix_world @ Vector(c)).y for c in o.bound_box),
                 min((o.matrix_world @ Vector(c)).z for c in o.bound_box)))
    mx = Vector((max((o.matrix_world @ Vector(c)).x for c in o.bound_box),
                 max((o.matrix_world @ Vector(c)).y for c in o.bound_box),
                 max((o.matrix_world @ Vector(c)).z for c in o.bound_box)))
    import numpy as _np
    _idx = _np.zeros(len(o.data.polygons), dtype=_np.int32)
    o.data.polygons.foreach_set("material_index", _idx)
    is_arm = any(o.name in v for v in groups.values())
    if is_arm:
        o.data.materials.clear(); o.data.materials.append(M_ARM)
    elif mx.z < 0.70 and (mx.x - mn.x) > 0.5:
        o.data.materials.clear(); o.data.materials.append(M_CAB)
    else:
        o.data.materials.clear(); o.data.materials.append(M_STEEL)

# ---------- 6. 肘部圆柱（补 CAD 缺失的肘腔填充） ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.075, depth=0.118,
                                    location=(P2.x, P2.y, P2.z),
                                    rotation=(0, math.radians(90), 0))
_dr = bpy.context.object
_dr.name = "关节_肘圆柱"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in _dr.data.polygons:
    p.use_smooth = True
_dr.data.materials.append(M_ARM)
groups['J3'].append(_dr.name)
print("=== 肘部圆柱", tuple(round(v, 4) for v in P2))

# ---------- 7. 骨架 ----------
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
        ob = bpy.data.objects[n]
        if ob.name.startswith("补_夹爪"):
            # 几何已是相对新法兰的坐标，直接挂父级，不再二次烘焙
            ob.parent = piv['J6']
            ob.matrix_parent_inverse = Matrix.Identity(4)
            ob.matrix_basis = Matrix.Identity(4)
            continue
        bake_into(ob, gname)
print("=== 烘焙完成")

# ---------- 夹爪对位：零位下把法兰中心对准新法兰 P4 ----------
for _n in piv:
    piv[_n].rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()
_grip = [o for o in bpy.data.objects if o.name.startswith("补_夹爪")]
_fl = bpy.data.objects.get("补_夹爪_法兰")
if _grip and _fl:
    _ws = [_fl.matrix_world @ Vector(c) for c in _fl.bound_box]
    _c = sum(_ws, Vector()) / 8
    _d = P4 - _c
    print(f"=== 夹爪法兰中心 {tuple(round(v,4) for v in _c)}  ->  P4 {tuple(round(v,4) for v in P4)}  修正 {tuple(round(v,4) for v in _d)}")
    for o in _grip:
        o.data.transform(Matrix.Translation(_d))
    bpy.context.view_layer.update()
    _ws = [_fl.matrix_world @ Vector(c) for c in _fl.bound_box]
    _c2 = sum(_ws, Vector()) / 8
    print(f"=== 对位后法兰中心 {tuple(round(v,4) for v in _c2)}  残差 {(_c2-P4).length*1000:.2f}mm")

# ---------- 8. 运动学 ----------
def _rot2(v, t):
    c, s = math.cos(t), math.sin(t)
    return Vector((v.x * c + v.y * s, -v.x * s + v.y * c))


def j2_f(yaw):
    """J2 在手臂平面内的前向坐标（相对 J1 轴）"""
    return (P1.x - C1.x) * math.sin(yaw) - (P1.y - C1.y) * math.cos(yaw)


def fk(yaw, t2, t3):
    W = _rot2(_E0, t2) + _rot2(_V0, t2 + t3)
    F = j2_f(yaw) + W.x
    U = P1.z + W.y
    return (C1.x + F * math.sin(yaw), C1.y - F * math.cos(yaw), U)


def ik(target):
    dx, dy = target[0] - C1.x, target[1] - C1.y
    F = math.hypot(dx, dy)
    yaw = math.atan2(dx, -dy) if F > 1e-6 else 0.0
    dF = F - j2_f(yaw)
    dU = target[2] - P1.z
    D = max(abs(LA - LB) + 0.02, min(LA + LB - 0.004, math.hypot(dF, dU)))
    cosg = max(-1.0, min(1.0, (D * D - LA * LA - LB * LB) / (2 * LA * LB)))
    gamma = -math.acos(cosg)
    psi = math.atan2(dU, dF) - math.atan2(LB * math.sin(gamma), LA + LB * math.cos(gamma))
    return yaw, A_ANG - psi, DELTA - gamma


# 目标点：沿用旧流程，整体下移 0.1726 与新台面对齐
HOME = (0.460, -1.330, 1.447)
APPROACH = (0.660, -1.750, 1.227)
PICK = (0.660, -1.750, 1.057)
LIFT = (0.660, -1.750, 1.287)
TRANSFER = (0.740, -1.460, 1.257)
PLACE = (0.740, -1.460, 1.067)
LIFT2 = (0.740, -1.460, 1.227)

POSES = {}
for k, v in (('HOME', HOME), ('APPROACH', APPROACH), ('PICK', PICK), ('LIFT', LIFT),
             ('TRANSFER', TRANSFER), ('PLACE', PLACE), ('LIFT2', LIFT2)):
    y_, a2, a3 = ik(v)
    g = fk(y_, a2, a3)
    print(f"=== IK {k:9s} yaw={math.degrees(y_):6.1f}° θ2={math.degrees(a2):6.1f}° "
          f"θ3={math.degrees(a3):6.1f}° 误差={math.dist(g,v)*1000:.1f}mm")
    POSES[k] = (y_, a2, a3)


def key_pose(frame, pose, roll4=0.0, roll6=0.0):
    yaw, t2, t3 = POSES[pose]
    piv['J1'].rotation_euler = (0, 0, yaw)
    piv['J2'].rotation_euler = (t2, 0, 0)
    piv['J3'].rotation_euler = (t3, 0, 0)
    piv['J5'].rotation_euler = (math.pi / 2 - (t2 + t3), 0, 0)   # 夹爪始终朝下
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
    (96,  'TRANSFER', R90, 0),
    (118, 'PLACE',    R90, R90),
    (132, 'PLACE',    R90, R90),
    (146, 'LIFT2',    R90, R90),
    (176, 'TRANSFER', 0,   0),
    (206, 'HOME',     0,   0),
    (240, 'HOME',     0,   0),
]
for f, p, r4, r6 in SEQ:
    key_pose(f, p, r4, r6)

# 夹爪开合
fingers = [o for o in bpy.data.objects if o.name.startswith(("补_夹爪_指", "补_夹爪_爪头"))]
base_x = {o.name: o.location.x for o in fingers}
sign = {o.name: (1 if ("指1" in o.name or "爪头1" in o.name) else -1) for o in fingers}
for f, amt in ((1, 0.020), (48, 0.020), (54, 0.0), (132, 0.0), (138, 0.020), (240, 0.020)):
    for o in fingers:
        o.location.x = base_x[o.name] + sign[o.name] * amt
        o.keyframe_insert("location", frame=f)

# ---------- 9. 工件 ----------
mat_wp = bpy.data.materials.get("工件_绿") or bpy.data.materials.new("工件_绿")
mat_wp.use_nodes = True
b = next((n for n in mat_wp.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if b:
    b.inputs['Base Color'].default_value = (0.10, 0.55, 0.32, 1)
    b.inputs['Roughness'].default_value = 0.55
mat_wp.diffuse_color = (0.10, 0.55, 0.32, 1)
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.880, -1.750, 0.811))
wp = bpy.context.object
wp.name = "工件_绿块"
wp.scale = (0.048, 0.048, 0.048)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
wp.data.materials.append(mat_wp)

BELT_START = Vector((0.760, -1.760, 0.811))
BELT_END = Vector((0.660, -1.760, 0.811))
CHUTE_PT = Vector((0.740, -1.460, 0.767))
TOOL_OFF = Vector((0.0, -0.150, 0.0))

j6 = piv['J6']
for f in range(1, 241):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    grasp = j6.matrix_world @ TOOL_OFF
    if f <= 36:
        pos = BELT_START.lerp(BELT_END, (f - 1) / 35.0)
    elif f <= 50:
        pos = BELT_END.copy()
    elif f <= 56:
        pos = BELT_END.lerp(grasp, (f - 50) / 6.0)
    elif f <= 132:
        pos = grasp.copy()
    elif f <= 140:
        pos = grasp.lerp(CHUTE_PT, (f - 132) / 8.0)
    else:
        pos = CHUTE_PT.copy()
    wp.location = pos
    wp.keyframe_insert("location", frame=f)
print("=== 工件关键帧完成")

# ---------- 10. 部件改名（面板列表可读） ----------
_JM = {'J1': '机械臂_底座', 'J2': '机械臂_大臂', 'J3': '机械臂_前臂',
       'J4': '机械臂_腕部', 'J6': '机械臂_法兰'}
_cnt = {}
_meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in _meshes:
    if o.name.startswith(("补_", "关节_", "工件_")):
        continue
    p_ = o.parent.name if o.parent else ""
    if p_.startswith("RIG_"):
        base = _JM.get(p_.replace("RIG_", ""), "机械臂")
    else:
        _ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
        _z = max(v.z for v in _ws)
        _sx = max(v.x for v in _ws) - min(v.x for v in _ws)
        if _z < 0.70:
            base = "工作台_机柜"
        elif _sx > 0.7:
            base = "工作台_台面"
        else:
            base = "工作台_工装"
    _cnt[base] = _cnt.get(base, 0) + 1
    o.name = f"{base}{_cnt[base]:02d}"
print("=== 改名完成", {k: v for k, v in sorted(_cnt.items())})

sc.frame_start = 1
sc.frame_end = 240
sc.render.fps = 24
sc.frame_set(1)

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_apply=True,
                          export_materials='EXPORT', export_yup=True,
                          export_animations=True, export_animation_mode='SCENE',
                          export_frame_range=True, export_force_sampling=True)
print("=== 导出:", OUT_GLB)
