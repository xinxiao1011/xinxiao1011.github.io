# -*- coding: utf-8 -*-
"""装配体4（整机单件 STL）重建六轴骨架 + 抓取动画。

轴位（对装配体4 几何实测）：
  J1 基座回转 (0.4546, -1.0228) 竖直         —— 转塔圆柱拟合 rms 3.0mm
  J2 肩       (0.4550, -1.0256, 1.1023) 沿 x —— 大臂根部圆柱 r=75 rms 1.7mm
  J3 肘       (0.4550, -1.0255, 1.5502) 沿 x —— 大臂上段 + 前臂后段两独立件
  J5 腕       (0.4550, -1.4761, 1.5926) 沿 x —— 腕部圆柱 r=50 rms 1.7mm
  J6 法兰     (0.4550, -1.5590, 1.5926) 沿 y —— 法兰盘前表面

台面 z=0.700，地面 z=0。
"""
import bpy, math, json
from mathutils import Vector, Matrix

SRC = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend"
GLB = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench_anim_draco.glb"
MATCH = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_match.json"
OUT_BLEND = r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend"
OUT_GLB = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench4.glb"

TABLE = 0.700
# 旧场景 -> 新场景的整体偏移（由 210 个块的包围盒匹配得出）
OFF = Vector((-0.0061, 0.0117, -0.0084))

bpy.ops.wm.open_mainfile(filepath=SRC)
COL = bpy.context.collection
sc = bpy.context.scene

# ---------- 1. 从旧 GLB 取回夹爪 / 三色灯 / 工件 ----------
before = set(o.name for o in bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GLB)
imported = [o for o in bpy.data.objects if o.name not in before]
print("=== 导入旧 GLB 对象", len(imported))

RIG6 = bpy.data.objects.get("RIG_J6")
if RIG6 is None:
    RIG6 = next(o for o in imported if o.name.startswith("RIG_J6"))
bpy.context.view_layer.update()
J6W = RIG6.matrix_world.copy()

KEEP_PROP = ("补_夹爪", "补_三色灯", "工件")
keepers = [o for o in imported if o.name.startswith(KEEP_PROP)]
others = [o for o in imported if o not in keepers]
for o in others:
    bpy.data.objects.remove(o, do_unlink=True)

grip, lamp, work = [], [], []
for o in keepers:
    if o.animation_data:
        o.animation_data_clear()
    mw = o.matrix_world.copy()
    local = J6W.inverted() @ mw
    o.parent = None
    if o.name.startswith("补_夹爪"):
        # 几何转为 J6 局部坐标，挂到新骨架时只需平移对位
        o.data.transform(local)
        o.matrix_world = Matrix.Identity(4)
        grip.append(o)
    else:
        o.matrix_world = Matrix.Translation(OFF) @ mw
        (lamp if o.name.startswith("补_三色灯") else work).append(o)
bpy.context.view_layer.update()
print("=== 取回 夹爪", len(grip), " 三色灯", len(lamp), " 工件", len(work))

# 三色灯：台面左前、电磁阀组右侧，立在台面板上（对应实拍）
#  实拍：灯在阀组右端 0.208 往 +x 一段距离，底座法兰平放在台面板 0.700 上
#  用"立柱轴线 + 安装夹底面"做**绝对定位**，源 GLB 里灯原本在哪都不影响（脚本可重复运行）
#  第五版：用户指了台面左中一块空位（x≈0.2~0.5、y≈−0.15~−0.5，左邻阀组、右邻芯片仓库），
#  说"这个区域随便一个位置都行"，取空地中心 (0.380, −0.300)
LAMP_XY = (0.380, -0.300)   # 立柱轴线落点
LAMP_TOP = 0.700            # 台面板上表面

def _bbox(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    mn = [1e9] * 3
    mx = [-1e9] * 3
    for o in objs:
        if o.type != 'MESH':
            continue
        oe = o.evaluated_get(dg)
        me = oe.to_mesh()
        for v in me.vertices:
            p = oe.matrix_world @ v.co
            for i in range(3):
                mn[i] = min(mn[i], p[i])
                mx[i] = max(mx[i], p[i])
        oe.to_mesh_clear()
    return mn, mx

bpy.context.view_layer.update()
_post = next(o for o in lamp if o.name.endswith("_立柱"))
_pmn, _pmx = _bbox([_post])
# z 锚点用**所有灯件的最低点**（= 地脚法兰底面）。不能绑在某个具体零件名上：
# 上一轮的"安装夹"已被新法兰替代，源 GLB 里已不存在，绑名字会 StopIteration。
_lmn, _lmx = _bbox(lamp)
LAMP_SHIFT = Vector((LAMP_XY[0] - (_pmn[0] + _pmx[0]) / 2,
                     LAMP_XY[1] - (_pmn[1] + _pmx[1]) / 2,
                     LAMP_TOP - _lmn[2]))
for o in lamp:
    if o.parent is None:
        o.matrix_world = Matrix.Translation(LAMP_SHIFT) @ o.matrix_world
bpy.context.view_layer.update()
print("=== 三色灯移位", tuple(round(v, 3) for v in LAMP_SHIFT))

# 换地脚：原来的"安装夹 + 背夹 + 2 颗夹螺栓"是夹铝型材棱边用的夹具，
# 立在平板上会像压在别的零件上。改成实拍那样一体的圆形白色地脚法兰（Ø110 × 22，带 3 颗螺钉）。
for _nm in ("安装夹", "背夹", "夹螺栓20", "夹螺栓60", "法兰"):
    _ob = bpy.data.objects.get("补_三色灯_" + _nm)
    if _ob:
        bpy.data.objects.remove(_ob, do_unlink=True)

import bmesh
_me = bpy.data.meshes.new("补_三色灯_法兰")
_bm = bmesh.new()
bmesh.ops.create_cone(_bm, cap_ends=True, cap_tris=False, segments=48,
                      radius1=0.055, radius2=0.055, depth=0.022,
                      matrix=Matrix.Translation((LAMP_XY[0], LAMP_XY[1], LAMP_TOP + 0.011)))
for _k in range(3):
    _a = math.radians(90 + 120 * _k)
    bmesh.ops.create_cone(_bm, cap_ends=True, cap_tris=False, segments=12,
                          radius1=0.0045, radius2=0.0045, depth=0.008,
                          matrix=Matrix.Translation((LAMP_XY[0] + 0.048 * math.cos(_a),
                                                     LAMP_XY[1] + 0.048 * math.sin(_a),
                                                     LAMP_TOP + 0.026)))
_bm.to_mesh(_me)
_bm.free()
_fl = bpy.data.objects.new("补_三色灯_法兰", _me)
bpy.context.scene.collection.objects.link(_fl)
_mat = bpy.data.materials.get("补_铝型材") or (_post.data.materials[0] if _post.data.materials else None)
if _mat:
    _fl.data.materials.append(_mat)
print("=== 三色灯地脚改圆形法兰 Ø110 × 22，3 颗螺钉")

# ---------- 2. 轴位 ----------
C1 = Vector((0.4546, -1.0228, TABLE))
P1 = Vector((0.4550, -1.0256, 1.1023))
P2 = Vector((0.4550, -1.0255, 1.5502))
P3 = Vector((0.4550, -1.4761, 1.5926))
P4 = Vector((0.4550, -1.5590, 1.5926))

_E0 = Vector((-(P2.y - P1.y), P2.z - P1.z))
_V0 = Vector((-(P3.y - P2.y), P3.z - P2.z))
LA, LB = _E0.length, _V0.length
A_ANG = math.atan2(_E0.y, _E0.x)
B_ANG = math.atan2(_V0.y, _V0.x)
DELTA = B_ANG - A_ANG
print(f"=== 肩→肘 {LA:.4f}  肘→腕 {LB:.4f}  臂展 {LA+LB:.4f}  "
      f"A={math.degrees(A_ANG):.1f}° B={math.degrees(B_ANG):.1f}°")

LOC = {'J1': C1, 'J2': P1, 'J3': P2, 'J5': P3, 'J4': P3, 'J6': P4}
PARENT = {'J1': None, 'J2': 'J1', 'J3': 'J2', 'J5': 'J3', 'J4': 'J5', 'J6': 'J4'}

# ---------- 3. 分组（沿用上一轮逐块核定的结果） ----------
mk = json.load(open(MATCH, encoding="utf-8"))
groups = {k: [] for k in ('J1', 'J2', 'J3', 'J4', 'J6')}
for new_name, gs in mk['arm'].items():
    if not bpy.data.objects.get(new_name):
        continue
    for g in gs:
        groups.setdefault(g, []).append(new_name)
        break
# J1 组里的 BLK007 是底座法兰（bolted 在台面上），不应随 J1 旋转
_static_base = groups.pop('J1', [])
groups['J1'] = []
for n in _static_base:
    print("=== 底座法兰改静态", n)
for o in grip:
    groups['J6'].append(o.name)
for k in groups:
    print("===", k, len(groups[k]), "件")

# ---------- 4. 材质 ----------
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


def srgb(*c):
    """按 sRGB 给出颜色，转成线性值写入 Base Color（否则会整体发白）"""
    def f(v):
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return tuple(f(v) for v in c)


M_ARM = mat("新_机械臂白", srgb(0.880, 0.885, 0.880), 0.40)
M_ALU = mat("新_结构铝", srgb(0.700, 0.715, 0.730), 0.42, 0.45)
M_TOP = mat("新_台面", srgb(0.760, 0.770, 0.775), 0.38, 0.30)
M_CAB = mat("新_柜体深灰", srgb(0.200, 0.215, 0.235), 0.58)
M_DARK = mat("新_深灰件", srgb(0.380, 0.400, 0.425), 0.52, 0.20)
M_BELT = mat("新_皮带黑", srgb(0.105, 0.110, 0.115), 0.75)

ARM_NAMES = set()
for v in groups.values():
    ARM_NAMES.update(v)

LAMP_BODY = bpy.data.objects.get("补_三色灯_立柱")
for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "关节_")):
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = [min(v[i] for v in ws) for i in range(3)]
    mx = [max(v[i] for v in ws) for i in range(3)]
    dx, dy = mx[0] - mn[0], mx[1] - mn[1]
    import numpy as _np
    o.data.polygons.foreach_set("material_index", _np.zeros(len(o.data.polygons), dtype=_np.int32))
    o.data.materials.clear()
    if o.name in ARM_NAMES or o.name == 'BLK007':   # 底座法兰也用机械臂白
        o.data.materials.append(M_ARM)
    elif mx[2] < 0.695:
        o.data.materials.append(M_CAB)
    elif o.name == 'BLK002':
        o.data.materials.append(M_TOP)
    elif mx[2] > 1.20:
        o.data.materials.append(M_ALU)
    elif dx > 0.6 or dy > 0.6:
        o.data.materials.append(M_ALU)
    elif o.name == 'BLK033':
        o.data.materials.append(M_BELT)
    else:
        o.data.materials.append(M_DARK)

# ---------- 5. 肘部填充（CAD 叉形缺中间体） ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=0.076, depth=0.112,
                                    location=(P2.x, P2.y, P2.z),
                                    rotation=(0, math.radians(90), 0))
_dr = bpy.context.object
_dr.name = "关节_肘圆柱"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for p in _dr.data.polygons:
    p.use_smooth = True
_dr.data.materials.append(M_ARM)
groups['J3'].append(_dr.name)
print("=== 肘部圆柱 r=0.076 宽 0.112 @", tuple(round(v, 4) for v in P2))

# ---------- 6. 骨架 ----------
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
            ob.parent = piv['J6']
            ob.matrix_parent_inverse = Matrix.Identity(4)
            ob.matrix_basis = Matrix.Identity(4)
            continue
        bake_into(ob, gname)
print("=== 烘焙完成")

# 夹爪对位：零位下把法兰中心对准新法兰
for _n in piv:
    piv[_n].rotation_euler = (0, 0, 0)
bpy.context.view_layer.update()
_fl = bpy.data.objects.get("补_夹爪_法兰")
if grip and _fl:
    _ws = [_fl.matrix_world @ Vector(c) for c in _fl.bound_box]
    _c = sum(_ws, Vector()) / 8
    _d = P4 - _c
    print(f"=== 夹爪法兰 {tuple(round(v,4) for v in _c)} -> P4 {tuple(round(v,4) for v in P4)} 修正 {tuple(round(v,4) for v in _d)}")
    for o in grip:
        o.data.transform(Matrix.Translation(_d))
    bpy.context.view_layer.update()
    _ws = [_fl.matrix_world @ Vector(c) for c in _fl.bound_box]
    print(f"=== 对位残差 {((sum(_ws, Vector())/8)-P4).length*1000:.2f}mm")

# ---------- 6.5 手指归位（幂等） ----------
# 坑：夹爪是从**上一轮导出的 GLB** 取回的，手指上带"张开"关键帧（±22mm），
# 每次取回都会把当前张开量烘进网格，重建一次就多错 22mm —— 多轮之后手指飞到
# 离手掌 190mm 处，看起来就是"爪子掉了"。这里改成绝对归位：
# 按掌心中线量出两指内侧面的位置，强制拉到"合拢夹住工件"的间距，与源 GLB 里的
# 漂移量无关，可重复运行。
# 2026-11-19 第 6 版：上一版取 24.2mm 是为了夹 48mm 工件，但把两指的**根部**顶出了
# 导向块（块半宽仅 23mm），张开时又外扩 22mm → 指根离导向块 23mm，看着就是"掉下来了"。
# 这个夹爪的 CAD 设计开口就是 32mm（合拢内侧面 ±16，指根压进导向块 7mm），所以按设计值
# 归位、张行程收到 4mm，指根任何时候都压在导向块下方；工件随之改成 32mm 方块。
GRIP_HALF = 0.0166          # 合拢时两指内侧面到掌心中线 = 16.6mm（工件 32mm，单边留 0.6mm）
STROKE = 0.004              # 张开行程，保证内侧面 ≤20.6mm，指根仍与导向块重叠 2.4mm
_palm = bpy.data.objects.get("补_夹爪_蓝色本体")
if _palm:
    _px = [v.co.x for v in _palm.data.vertices]
    _cx = (min(_px) + max(_px)) / 2
    for _side, _suf in ((-1, "-1"), (1, "1")):
        _ref = bpy.data.objects.get("补_夹爪_指" + _suf)
        if _ref is None:
            continue
        _fx = [v.co.x for v in _ref.data.vertices]
        _inner = max(_fx) if _side < 0 else min(_fx)
        _want = _cx + _side * GRIP_HALF
        _dx = _want - _inner
        for _pre in ("指", "爪头"):
            _o = bpy.data.objects.get("补_夹爪_" + _pre + _suf)
            if _o:
                _o.data.transform(Matrix.Translation((_dx, 0.0, 0.0)))
        print(f"=== 手指{_suf} 内侧面 {_inner:.4f} -> {_want:.4f}  平移 {_dx*1000:+.1f}mm")
    bpy.context.view_layer.update()

# ---------- 7. 运动学 ----------
def _rot2(v, t):
    c, s = math.cos(t), math.sin(t)
    return Vector((v.x * c + v.y * s, -v.x * s + v.y * c))


def j2_f(yaw):
    return (P1.x - C1.x) * math.sin(yaw) - (P1.y - C1.y) * math.cos(yaw)


def fk(yaw, t2, t3):
    W = _rot2(_E0, t2) + _rot2(_V0, t2 + t3)
    F = j2_f(yaw) + W.x
    return (C1.x + F * math.sin(yaw), C1.y - F * math.cos(yaw), P1.z + W.y)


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


# 目标点 = J6 位置（工具沿 -z 下垂 150mm 到夹爪中心）
BELT_TOP = 0.852
TOOL_H = 0.1085         # J6 到工件中心：两指在 J6 局部 -0.090~-0.127，取中点
WRIST_D = 0.083         # P3(腕) 到 P4(法兰) 的距离
TOOL_DROP = TOOL_H + WRIST_D   # 腕到抓取中心
PART = 0.032            # 工件边长：与夹爪 CAD 设计开口（32mm）一致
BELT_Y0 = -1.130        # 工件上皮带的位置
BELT_YPICK = -1.285     # 抓取位（避开 y-1.49 的检测立杆）
BELT_X = 1.010
NEST = (0.420, -1.548, 0.898)   # 治具中间载位

PG = (BELT_X, BELT_YPICK, BELT_TOP + PART / 2 + TOOL_DROP)
NG = (NEST[0], NEST[1], NEST[2] + PART / 2 + TOOL_DROP)
HOME = (0.520, -1.330, 1.400)

POSES = {}
for k, v in (('HOME', HOME),
             ('APPR', (PG[0], PG[1], PG[2] + 0.120)),
             ('PICK', PG),
             ('LIFT', (PG[0], PG[1], PG[2] + 0.130)),
             ('TRANS', (NG[0], NG[1], NG[2] + 0.140)),
             ('PLACE', NG),
             ('LIFT2', (NG[0], NG[1], NG[2] + 0.140))):
    y_, a2, a3 = ik(v)
    g = fk(y_, a2, a3)
    print(f"=== IK {k:6s} yaw={math.degrees(y_):6.1f}° θ2={math.degrees(a2):6.1f}° "
          f"θ3={math.degrees(a3):6.1f}° 误差={math.dist(g,v)*1000:.1f}mm")
    POSES[k] = (y_, a2, a3)


def key_pose(frame, pose, roll4=0.0, roll6=0.0):
    yaw, t2, t3 = POSES[pose]
    piv['J1'].rotation_euler = (0, 0, yaw)
    piv['J2'].rotation_euler = (t2, 0, 0)
    piv['J3'].rotation_euler = (t3, 0, 0)
    piv['J5'].rotation_euler = (math.pi / 2 - (t2 + t3), 0, 0)
    piv['J4'].rotation_euler = (0, roll4, 0)
    piv['J6'].rotation_euler = (0, roll6, 0)
    for n in ('J1', 'J2', 'J3', 'J5', 'J4', 'J6'):
        piv[n].keyframe_insert("rotation_euler", frame=frame)


R90 = math.radians(90)
SEQ = [(1, 'HOME', 0, 0), (30, 'APPR', 0, 0), (48, 'PICK', 0, 0), (60, 'LIFT', 0, 0),
       (96, 'TRANS', R90, 0), (118, 'PLACE', R90, R90), (132, 'PLACE', R90, R90),
       (146, 'LIFT2', R90, R90), (176, 'TRANS', 0, 0), (206, 'HOME', 0, 0), (240, 'HOME', 0, 0)]
for f, p, r4, r6 in SEQ:
    key_pose(f, p, r4, r6)

# 夹爪开合
fingers = [o for o in bpy.data.objects if o.name.startswith(("补_夹爪_指", "补_夹爪_爪头"))]
base_x = {o.name: o.location.x for o in fingers}
sign = {o.name: (1 if ("指1" in o.name or "爪头1" in o.name) else -1) for o in fingers}
for f, amt in ((1, STROKE), (44, STROKE), (52, 0.0), (132, 0.0), (140, STROKE), (240, STROKE)):
    for o in fingers:
        o.location.x = base_x[o.name] + sign[o.name] * amt
        o.keyframe_insert("location", frame=f)

# ---------- 8. 工件 ----------
# 每一轮都重建：旧工件是 48mm 方块，塞不进 32mm 设计开口的夹爪，且从 GLB 取回会带上
# 上一轮的关键帧位移。直接删掉重建 32mm 方块，位置完全由下面的关键帧决定。
for o in work:
    if bpy.data.objects.get(o.name):
        bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.mesh.primitive_cube_add(size=1.0, location=(BELT_X, BELT_Y0, BELT_TOP + PART / 2))
wp = bpy.context.object
wp.name = "工件_绿块"
wp.scale = (PART, PART, PART)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
wp.data.materials.clear()
wp.data.materials.append(mat("工件_绿", srgb(0.10, 0.52, 0.34), 0.55))
print("=== 重建工件 32mm 方块")

CHIP_Z = BELT_TOP + PART / 2
j6 = piv['J6']
TOOL_OFF = Vector((0.0, -TOOL_H, 0.0))
for f in range(1, 241):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    grasp = j6.matrix_world @ TOOL_OFF
    if f <= 34:
        pos = Vector((BELT_X, BELT_Y0, CHIP_Z)).lerp(Vector((BELT_X, BELT_YPICK, CHIP_Z)), (f - 1) / 33.0)
    elif f <= 52:
        pos = Vector((BELT_X, BELT_YPICK, CHIP_Z))
    elif f <= 58:
        pos = Vector((BELT_X, BELT_YPICK, CHIP_Z)).lerp(grasp, (f - 52) / 6.0)
    elif f <= 132:
        pos = grasp.copy()
    elif f <= 140:
        pos = grasp.lerp(Vector((NEST[0], NEST[1], NEST[2] + PART / 2)), (f - 132) / 8.0)
    else:
        pos = Vector((NEST[0], NEST[1], NEST[2] + PART / 2))
    wp.location = pos
    wp.keyframe_insert("location", frame=f)
print("=== 工件关键帧完成，从", round(BELT_Y0, 3), "送到", NEST)

# ---------- 9. 命名 ----------
_JM = {'J1': '机械臂_底座', 'J2': '机械臂_大臂', 'J3': '机械臂_前臂',
       'J4': '机械臂_腕部', 'J6': '机械臂_法兰'}
_cnt = {}
for o in [x for x in bpy.data.objects if x.type == 'MESH']:
    if o.name.startswith(("补_", "关节_", "工件_")):
        continue
    p_ = o.parent.name if o.parent else ""
    if p_.startswith("RIG_"):
        base = _JM.get(p_.replace("RIG_", ""), "机械臂")
    else:
        _ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
        _z = max(v.z for v in _ws)
        _sx = max(v.x for v in _ws) - min(v.x for v in _ws)
        _sy = max(v.y for v in _ws) - min(v.y for v in _ws)
        if _z < 0.695:
            base = "工作台_柜体"
        elif _sx > 0.7 or _sy > 0.7:
            base = "工作台_台面"
        else:
            base = "工作台_工装"
    _cnt[base] = _cnt.get(base, 0) + 1
    o.name = f"{base}{_cnt[base]:02d}"
print("=== 改名", dict(sorted(_cnt.items())))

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
