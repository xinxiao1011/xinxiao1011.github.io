import bpy, math
from mathutils import Vector, Euler, Matrix

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_anim.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)
COL = bpy.context.collection

for o in list(bpy.data.objects):
    if o.name.startswith("RIG_"):
        bpy.data.objects.remove(o, do_unlink=True)

P0 = Vector((0.460, -1.000, 0.881))
P1 = Vector((0.460, -1.035, 1.230))
P2 = Vector((0.460, -1.035, 1.752))
P4 = Vector((0.460, -1.330, 1.780))
P5 = Vector((0.460, -1.560, 1.780))
L1 = P2.z - P1.z
L2 = (-P5.y) - (-P1.y)
SEGS = [(P0, P1), (P1, P2), (P2, P4), (P4, P5)]


def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    return mn, mx


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


groups = {'J1': [], 'J2': [], 'J3': [], 'J5': []}
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    n = o.name
    mn, mx = bbox(o)
    d = mx - mn
    c = (mn + mx) / 2
    base_d = math.hypot(c.x - P0.x, c.y - P0.y)

    if n.startswith("补_"):
        if not n.startswith("补_夹爪"):
            continue
    elif n.startswith(("安全光幕", "光幕夹")):
        continue
    else:
        # 排除台面板 / 框架这类超大件
        if d.x > 0.55 or d.y > 0.55 or d.z > 0.95:
            continue
        if mn.z < 0.895 and base_d > 0.21:
            continue

    dmin = min(seg_dist(c, a, b) for a, b in SEGS)
    if dmin > 0.30:
        continue
    if c.z < 1.17 and base_d < 0.21:
        groups['J1'].append(n)
    elif c.y <= -1.33:
        groups['J5'].append(n)
    elif c.z >= 1.64:
        groups['J3'].append(n)
    elif c.z >= 1.08 and abs(c.y + 1.03) < 0.42 and abs(c.x - P1.x) < 0.30:
        groups['J2'].append(n)

for k in ('J1', 'J2', 'J3', 'J5'):
    print(f"=== {k}: {len(groups[k])} 件 -> {', '.join(sorted(groups[k])[:6])}")

pivots = {}
loc_of = {'J1': P0, 'J2': P1, 'J3': P2, 'J5': P4}
parent_of = {'J1': None, 'J2': 'J1', 'J3': 'J2', 'J5': 'J3'}
for name in ('J1', 'J2', 'J3', 'J5'):
    e = bpy.data.objects.new(f"RIG_{name}", None)
    COL.objects.link(e)
    e.empty_display_size = 0.04
    e.location = loc_of[name]
    e.rotation_mode = 'XYZ'
    pivots[name] = e
for name in ('J2', 'J3', 'J5'):
    p_name = parent_of[name]
    pivots[name].parent = pivots[p_name]
    # 不能用 matrix_world（新建物体尚未刷新依赖图），直接用父枢轴的平移构造逆矩阵
    pivots[name].matrix_parent_inverse = Matrix.Translation(-loc_of[p_name])
bpy.context.view_layer.update()

for gname, names in groups.items():
    P = loc_of[gname]
    for n in names:
        o = bpy.data.objects[n]
        W = o.matrix_world.copy()
        # glTF 导出器会把物体变换烘进网格顶点，因此这里主动烘焙：
        # 顶点改到「以枢轴为原点」的坐标，子节点保持单位变换
        if o.data.users > 1:
            o.data = o.data.copy()
        o.data.transform(Matrix.Translation(-P) @ W)
        o.parent = pivots[gname]
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_basis = Matrix.Identity(4)

# ---------------- 运动学 ----------------
def ik(target, elbow=1.0):
    dx = target[0] - P1.x
    dy = target[1] - P1.y
    r = math.hypot(dx, dy)
    dz = target[2] - P1.z
    yaw = math.atan2(dx, -dy) if r > 1e-6 else 0.0
    D = math.hypot(r, dz)
    D = max(abs(L1 - L2) + 0.01, min(L1 + L2 - 0.01, D))
    cosd = max(-1.0, min(1.0, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2)))
    delta = elbow * math.acos(cosd)
    t2 = math.atan2(r, dz) - math.atan2(L2 * math.sin(delta), L1 + L2 * math.cos(delta))
    t3 = delta - math.pi / 2
    return yaw, t2, t3


def fk(yaw, t2, t3):
    beta = t2 + t3 + math.pi / 2
    rr = L1 * math.sin(t2) + L2 * math.sin(beta)
    zz = L1 * math.cos(t2) + L2 * math.cos(beta)
    return (P1.x + rr * math.sin(yaw), P1.y - rr * math.cos(yaw), P1.z + zz)


def check(t):
    y_, a2, a3 = ik(t)
    g = fk(y_, a2, a3)
    print(f"=== IK {t} -> yaw={math.degrees(y_):6.1f} θ2={math.degrees(a2):6.1f} θ3={math.degrees(a3):6.1f} | 实测 {tuple(round(v,3) for v in g)} 误差 {math.dist(g,t)*1000:.1f}mm")
    return y_, a2, a3


HOME = (0.460, -1.560, 1.780)
HOVER_BELT = (0.550, -1.760, 1.225)
PICK = (0.550, -1.760, 1.005)
LIFT = (0.550, -1.760, 1.270)
HOVER_CHUTE = (0.420, -1.305, 1.265)
PLACE = (0.420, -1.305, 1.010)
LIFT2 = (0.420, -1.305, 1.240)

poses = {k: check(v) for k, v in dict(HOME=HOME, HOVER_BELT=HOVER_BELT, PICK=PICK,
                                      LIFT=LIFT, HOVER_CHUTE=HOVER_CHUTE,
                                      PLACE=PLACE, LIFT2=LIFT2).items()}

# ---------------- 关键帧 ----------------
def key_pose(frame, pose):
    yaw, t2, t3 = poses[pose] if isinstance(pose, str) else pose
    pivots['J1'].rotation_euler = (0, 0, yaw)
    pivots['J2'].rotation_euler = (t2, 0, 0)
    pivots['J3'].rotation_euler = (t3, 0, 0)
    for n, e in (('J1', pivots['J1']), ('J2', pivots['J2']), ('J3', pivots['J3'])):
        e.keyframe_insert("rotation_euler", frame=frame)


SEQ = [(1, 'HOME'), (30, 'HOVER_BELT'), (44, 'PICK'), (60, 'LIFT'),
       (96, 'HOVER_CHUTE'), (110, 'PLACE'), (132, 'LIFT2'), (196, 'HOME'), (240, 'HOME')]
for f, p in SEQ:
    key_pose(f, p)

# 夹爪开合（指尖沿局部 x 张合）
fingers = [o for o in bpy.data.objects if o.name.startswith("补_夹爪_指") or o.name.startswith("补_夹爪_爪头")]
base_x = {o.name: o.location.x for o in fingers}
sign = {o.name: (1 if ("指1" in o.name or "爪头1" in o.name) else -1) for o in fingers}


def grip(frame, open_amt):
    for o in fingers:
        o.location.x = base_x[o.name] + sign[o.name] * open_amt
        o.keyframe_insert("location", frame=frame)


for f, amt in ((1, 0.020), (44, 0.020), (50, 0.0), (110, 0.0), (118, 0.020), (240, 0.020)):
    grip(f, amt)

# 挡料气缸动作
for i in range(3):
    rod = bpy.data.objects.get(f"补_挡料气缸{i}_杆")
    if not rod:
        continue
    y0 = rod.location.y
    for f, dy in ((1, 0.0), (44, 0.0), (52, 0.030), (108, 0.030), (118, 0.0), (240, 0.0)):
        rod.location.y = y0 + dy
        rod.keyframe_insert("location", frame=f)

# 曲线平滑（默认 Bezier + AUTO_CLAMPED 句柄，无需手动设置）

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
