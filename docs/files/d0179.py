"""按实拍照片重排整台设备（第 7 轮）
台面坐标：主台面 x 0.064~1.146  y -1.744~-0.092  z 0.881
          前延伸台面 x 0.063~1.210  y -2.349~-1.747  z 0.876
操作者在 -y 侧，向 +y 看：图像左侧 = x 小，图像右侧 = x 大
"""
import bpy, bmesh, math
from mathutils import Vector, Euler

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_v3.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)

# 清掉旧的补全件
for o in list(bpy.data.objects):
    if o.name.startswith(("补_", "光幕夹_", "安全光幕")):
        bpy.data.objects.remove(o, do_unlink=True)

COL = bpy.context.collection
TABLE = 0.881          # 主台面顶
EXT = 0.876            # 前延伸台面顶


def mat(name, color, rough=0.45, metal=0.0, alpha=1.0, emit=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = (*color, alpha)
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = m.node_tree.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if out is None:
            out = m.node_tree.nodes.new('ShaderNodeOutputMaterial')
        m.node_tree.links.new(b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Alpha"].default_value = alpha
    if emit > 0 and "Emission Color" in b.inputs:
        b.inputs["Emission Color"].default_value = (*color, 1)
        b.inputs["Emission Strength"].default_value = emit
    if alpha < 1:
        m.blend_method = 'BLEND'
    return m


M_ALU = mat("补_铝型材", (0.76, 0.78, 0.80), 0.34, 0.80)
M_STEEL = mat("补_不锈钢", (0.70, 0.72, 0.75), 0.24, 0.92)
M_HOTPLATE = mat("补_加热台面", (0.66, 0.60, 0.50), 0.42, 0.85)
M_WHITE = mat("补_白色塑料", (0.92, 0.92, 0.93), 0.55)
M_BLACK = mat("补_黑色", (0.055, 0.055, 0.062), 0.62)
M_RUBBER = mat("补_皮带橡胶", (0.035, 0.035, 0.04), 0.88)
M_BLUE = mat("补_蓝色", (0.10, 0.30, 0.80), 0.42)
M_RED = mat("补_红色", (0.72, 0.09, 0.08), 0.45)
M_GREEN = mat("补_绿色", (0.10, 0.60, 0.22), 0.45)
M_AMBER = mat("补_黄色", (0.95, 0.62, 0.05), 0.45)
M_ORANGE = mat("补_橙色", (0.90, 0.42, 0.06), 0.50)
M_SCREEN = mat("补_屏幕", (0.03, 0.05, 0.08), 0.15, 0.3)
M_MCGS = mat("补_MCGS黑屏", (0.008, 0.009, 0.012), 0.55, 0.0)
M_LED = mat("补_LED红", (0.95, 0.11, 0.06), 0.35, 0.0, 1.0, 2.2)
M_GLASS = mat("补_光幕玻璃", (0.95, 0.78, 0.15), 0.12, 0.0, 0.30, 0.9)
M_GREY = mat("补_灰色电箱", (0.55, 0.56, 0.58), 0.55)
M_TERM = mat("补_端子灰", (0.62, 0.63, 0.65), 0.60)
M_KEYPAD = mat("补_按键深灰", (0.19, 0.20, 0.21), 0.55)


def box(name, center, size, material, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    ob.location = center
    ob.rotation_euler = Euler(rot)
    me.materials.append(material)
    return ob


def cyl(name, center, radius, depth, material, axis='Z', segs=20, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs,
                          radius1=radius, radius2=radius, depth=depth)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    ob.location = center
    base = {'Z': (0, 0, 0), 'X': (0, math.radians(90), 0), 'Y': (math.radians(90), 0, 0)}[axis]
    ob.rotation_euler = Euler((base[0] + rot[0], base[1] + rot[1], base[2] + rot[2]))
    me.materials.append(material)
    return ob


def smooth(ob):
    for p in ob.data.polygons:
        p.use_smooth = True


def tube(name, pts, radius, material):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = radius
    cu.bevel_resolution = 2
    cu.resolution_u = 8
    sp = cu.splines.new('BEZIER')
    sp.bezier_points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        bp = sp.bezier_points[i]
        bp.co = Vector(p)
        bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ob = bpy.data.objects.new(name, cu)
    COL.objects.link(ob)
    cu.materials.append(material)
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.convert(target='MESH')
    return bpy.context.view_layer.objects.active


def chain(name, p0, p1, ctrl, n, w, h, material):
    p0, p1, ctrl = Vector(p0), Vector(p1), Vector(ctrl)
    for i in range(n):
        t = i / (n - 1)
        p = (1 - t) ** 2 * p0 + 2 * (1 - t) * t * ctrl + t * t * p1
        box(f"{name}{i}", p, (w, 0.020, h), material)


# ============ 1. 传送带（横跨台面前沿，x 0.06~0.78） ============
BX0, BX1 = 0.060, 0.780
BCX = (BX0 + BX1) / 2
BELT_Y, BELT_W = -1.760, 0.200
BELT_TOP = 0.952
box("补_传送带_皮带", (BCX, BELT_Y, BELT_TOP - 0.006), (BX1 - BX0, BELT_W, 0.012), M_RUBBER)
for s, nm in ((-1, "前"), (1, "后")):
    box(f"补_传送带_梁{nm}", (BCX, BELT_Y + s * (BELT_W / 2 + 0.014), BELT_TOP - 0.026),
        (BX1 - BX0 + 0.05, 0.026, 0.052), M_ALU)
box("补_传送带_床身", (BCX, BELT_Y, BELT_TOP - 0.052), (BX1 - BX0, BELT_W + 0.02, 0.014), M_ALU)
for nm, xx in (("A", BX0 + 0.02), ("B", BX1 - 0.02)):
    o = cyl(f"补_传送带_端辊{nm}", (xx, BELT_Y, BELT_TOP - 0.014), 0.022, BELT_W + 0.01, M_STEEL, axis='Y')
    smooth(o)
box("补_传送带_电机", (BX1 + 0.035, BELT_Y + 0.020, BELT_TOP - 0.050), (0.080, 0.090, 0.078), M_BLACK)
for i, xx in enumerate((BX0 + 0.08, BCX, BX1 - 0.08)):
    for s in (-1, 1):
        box(f"补_传送带_支腿{i}{'ab'[s > 0]}", (xx, BELT_Y + s * (BELT_W / 2 - 0.01), BELT_TOP - 0.088),
            (0.028, 0.028, 0.072), M_ALU)

# 挡料/定位气缸（挂在皮带后侧）
for i, xx in enumerate((0.660, 0.720, 0.780)):
    by = BELT_Y + 0.135
    box(f"补_挡料气缸{i}_体", (xx, by, TABLE + 0.036), (0.040, 0.052, 0.056), M_BLUE)
    cyl(f"补_挡料气缸{i}_杆", (xx, by - 0.020, TABLE + 0.072), 0.007, 0.050, M_STEEL, axis='Y')
    box(f"补_挡料气缸{i}_板", (xx, by - 0.046, TABLE + 0.070), (0.034, 0.010, 0.030), M_STEEL)
    box(f"补_挡料气缸{i}_座", (xx, by, TABLE + 0.008), (0.052, 0.070, 0.016), M_ALU)

# ============ 2. 高立柱 + 顶部光电传感器（实拍：传送带前方的细长铝柱） ============
PX, PY = 0.575, -1.980
cyl("补_立柱_底座", (PX, PY, EXT + 0.008), 0.042, 0.016, M_BLACK)
cyl("补_立柱_柱身", (PX, PY, EXT + 0.520), 0.019, 0.960, M_ALU)
smooth(bpy.data.objects["补_立柱_柱身"])
box("补_立柱_顶帽", (PX, PY, EXT + 1.000), (0.042, 0.042, 0.014), M_ALU)
# 传感器（黑色方头 + 蓝色夹座）
box("补_立柱_夹座", (PX + 0.026, PY, EXT + 0.610), (0.034, 0.034, 0.036), M_BLACK)
box("补_立柱_传感器", (PX + 0.038, PY, EXT + 0.610), (0.030, 0.024, 0.052), M_BLACK)
box("补_立柱_标签", (PX + 0.036, PY - 0.013, EXT + 0.620), (0.020, 0.002, 0.024), M_WHITE)
cyl("补_立柱_镜头", (PX + 0.055, PY, EXT + 0.600), 0.008, 0.020, M_STEEL, axis='X')
# 绿色 / 黑色线缆沿柱身下垂
tube("补_立柱_绿线", [(PX + 0.010, PY + 0.012, EXT + 0.960),
                    (PX + 0.028, PY + 0.020, EXT + 0.780),
                    (PX + 0.014, PY + 0.006, EXT + 0.520),
                    (PX + 0.006, PY - 0.004, EXT + 0.220),
                    (PX - 0.010, PY - 0.020, EXT + 0.030)], 0.0042, M_GREEN)
tube("补_立柱_黑线", [(PX + 0.014, PY + 0.004, EXT + 0.955),
                    (PX + 0.034, PY + 0.010, EXT + 0.720),
                    (PX + 0.020, PY - 0.002, EXT + 0.400),
                    (PX + 0.004, PY - 0.014, EXT + 0.040)], 0.0038, M_BLACK)

# ============ 3. 三条白色 V 形成品料仓（机器人右前侧，皮带右端之后） ============
def vchute(prefix, cx, cy, length, width, height, material):
    y0 = cy - length / 2
    y1 = cy + length / 2
    th = 0.012
    half = width / 2
    for s in (-1, 1):
        ang = math.radians(28) * (-s)
        box(f"补_{prefix}_斜板{s}", (cx + s * half * 0.5, cy, TABLE + height - 0.018),
            (width * 0.62, length, th), material, rot=(0, ang, 0))
    for nm, yy in (("端A", y0), ("端B", y1)):
        box(f"补_{prefix}_{nm}", (cx, yy, TABLE + height - 0.018), (width, th, 0.03), material)
    box(f"补_{prefix}_底板", (cx, cy, TABLE + 0.030), (width * 0.92, length, 0.010), material)
    for i, xx in enumerate((cx - half * 0.6, cx + half * 0.6)):
        for j, yy in enumerate((y0 + 0.03, y1 - 0.03)):
            box(f"补_{prefix}_腿{i}{j}", (xx, yy, TABLE + 0.016), (0.016, 0.016, 0.032), material)


vchute("料槽_1", 0.660, -1.460, 0.220, 0.095, 0.085, M_WHITE)
vchute("料槽_2", 0.740, -1.460, 0.220, 0.095, 0.085, M_WHITE)
vchute("料槽_3", 0.820, -1.460, 0.220, 0.095, 0.085, M_WHITE)

# 槽内成品件（绿 / 红 / 红，与实拍一致）
box("补_成品件_1", (0.660, -1.505, TABLE + 0.048), (0.044, 0.044, 0.030), M_GREEN)
box("补_成品件_2", (0.740, -1.505, TABLE + 0.048), (0.044, 0.044, 0.030), M_RED)
box("补_成品件_3", (0.820, -1.505, TABLE + 0.048), (0.044, 0.044, 0.030), M_RED)

# ============ 4. 触摸屏（装在原件已有的白色控制台斜顶上，最右前角） ============
CX2, CY2, CZ2 = 1.030, -1.364, 1.023     # 原件 GZTJXB.120 顶面实测 z=1.023
tilt = math.radians(28)
box("补_控制台_屏座", (CX2, CY2, CZ2 + 0.006), (0.200, 0.100, 0.012), M_WHITE)
box("补_控制台_屏框", (CX2, CY2 + 0.002, CZ2 + 0.034), (0.196, 0.100, 0.014), M_BLACK, rot=(tilt, 0, 0))
box("补_控制台_屏幕", (CX2, CY2 - 0.004, CZ2 + 0.040), (0.176, 0.082, 0.004), M_SCREEN, rot=(tilt, 0, 0))
cyl("补_控制台_急停", (CX2 - 0.072, CY2 + 0.062, CZ2 + 0.014), 0.016, 0.020, M_RED)
cyl("补_控制台_急停座", (CX2 - 0.072, CY2 + 0.062, CZ2 + 0.002), 0.020, 0.008, M_AMBER)
box("补_控制台_铭牌", (CX2 + 0.072, CY2 + 0.062, CZ2 + 0.008), (0.052, 0.020, 0.006), M_ALU)

# ============ 5. 按键工位：直接装在原件两台白色台面顶上（不新建台架） ============
# 原件事实：GZTJXB.008 台面 z=1.193（靠后、较高）/ GZTJXB.031 台面 z=1.101（靠前、较低）
def keypad_top(prefix, cx, cy, top_z, pads=4, knobs=2, pad_dx=0.042, pad_dy=0.028, knob_dy=0.092):
    for i in range(pads):
        px = cx + (-pad_dx if i % 2 == 0 else pad_dx)
        py = cy + (-pad_dy if i < 2 else pad_dy)
        box(f"补_{prefix}_键{i}", (px, py, top_z + 0.006), (0.042, 0.042, 0.012), M_KEYPAD)
    for i in range(knobs):
        px = cx + (-0.048 + i * 0.096)
        cyl(f"补_{prefix}_旋钮{i}", (px, cy + knob_dy, top_z + 0.016), 0.011, 0.030, M_BLACK)


keypad_top("工位A", 0.680, -0.455, 1.193)                        # 原件高位台（3 格空槽）
keypad_top("工位B", 0.680, -0.632, 1.101, pads=0, knobs=2, knob_dy=0.030)       # 原件低位台（已有两个白块）

# ============ 6. 三色料盘塔（后右角，红黄绿叠盘） ============
TX3, TY3 = 0.862, -0.330
cyl("补_料盘塔_底座", (TX3, TY3, TABLE + 0.008), 0.046, 0.016, M_BLACK)
cyl("补_料盘塔_立柱", (TX3, TY3, TABLE + 0.130), 0.020, 0.250, M_WHITE)
for i, mm in enumerate((M_BLACK, M_GREEN, M_RED, M_AMBER)):
    o = cyl(f"补_料盘塔_盘{i}", (TX3, TY3, TABLE + 0.048 + i * 0.034), 0.042, 0.030, mm, segs=24)
    smooth(o)
cyl("补_料盘塔_顶盖", (TX3, TY3, TABLE + 0.190), 0.024, 0.012, M_WHITE)

# ============ 7. 工件送料台（三个绿色工件 + 绿色压头 + 橙色指示灯条） ============
FX, FY = 0.180, -0.780
TOPZ = TABLE + 0.130
box("补_送料台_面板", (FX, FY, TOPZ), (0.240, 0.200, 0.012), M_WHITE)
for sx in (-1, 1):
    for sy in (-1, 1):
        box(f"补_送料台_腿{sx}{sy}", (FX + sx * 0.100, FY + sy * 0.080, TABLE + (TOPZ - TABLE) / 2),
            (0.018, 0.018, TOPZ - TABLE), M_ALU)
    box(f"补_送料台_横撑{sx}", (FX + sx * 0.100, FY, TABLE + 0.045), (0.014, 0.170, 0.014), M_ALU)
for i in range(3):
    o = cyl(f"补_送料台_工件{i}", (FX - 0.070 + i * 0.070, FY + 0.020, TOPZ + 0.014), 0.028, 0.028,
            M_GREEN, segs=24)
    smooth(o)
    cyl(f"补_送料台_工件座{i}", (FX - 0.070 + i * 0.070, FY + 0.020, TOPZ + 0.001), 0.030, 0.006, M_ALU)
# 绿色下压头（挂在后方一根短立柱上）
box("补_送料台_立座", (FX + 0.020, FY + 0.106, TOPZ + 0.030), (0.040, 0.024, 0.060), M_ALU)
box("补_送料台_压头臂", (FX + 0.020, FY + 0.078, TOPZ + 0.062), (0.034, 0.060, 0.022), M_GREEN)
cyl("补_送料台_压头杆", (FX + 0.020, FY + 0.050, TOPZ + 0.042), 0.009, 0.030, M_STEEL)
# 橙色指示灯条（沿面板后沿）
box("补_送料台_灯条轨", (FX, FY + 0.088, TOPZ + 0.010), (0.220, 0.016, 0.010), M_ALU)
for i in range(5):
    box(f"补_送料台_灯{i}", (FX - 0.084 + i * 0.042, FY + 0.088, TOPZ + 0.018), (0.030, 0.014, 0.010), M_ORANGE)

# ============ 8. 电子秤（白壳 + 铝秤盘 + 数码窗） ============
SX2, SY2 = 0.310, -1.250
box("补_电子秤_底座", (SX2, SY2, TABLE + 0.027), (0.150, 0.140, 0.054), M_WHITE)
box("补_电子秤_秤盘", (SX2, SY2, TABLE + 0.058), (0.128, 0.118, 0.008), M_ALU)
box("补_电子秤_框", (SX2, SY2 - 0.071, TABLE + 0.036), (0.074, 0.006, 0.028), M_BLACK)
box("补_电子秤_屏", (SX2, SY2 - 0.074, TABLE + 0.036), (0.064, 0.003, 0.020), M_SCREEN)
for sx in (-1, 1):
    for sy in (-1, 1):
        cyl(f"补_电子秤_脚{sx}{sy}", (SX2 + sx * 0.058, SY2 + sy * 0.052, TABLE + 0.004),
            0.008, 0.008, M_BLACK)

# ============ 9. MCGS 触摸屏控制器（白色前框 + 大黑屏 + 底部黑条；屏面朝前 -y，后倾 12°） ============
# 实拍：MCGS TPC7062 系列一体机，白壳厚边框、屏区占绝大部分，下沿一条黑色长条（接口/铭牌带）
KX, KY = 1.020, -0.505
KPIV = (KX, KY, TABLE + 0.010)      # 后下缘为支点
KANG = math.radians(-12)


def _kpt(dy, dz):
    c, s = math.cos(KANG), math.sin(KANG)
    return (KPIV[1] + dy * c - dz * s, KPIV[2] + dy * s + dz * c)


def kbox(name, dx, dy, dz, size, m):
    y, z = _kpt(dy, dz)
    return box(name, (KPIV[0] + dx, y, z), size, m, rot=(KANG, 0, 0))


kbox("补_控制器_外壳", 0.0, -0.018, 0.090, (0.226, 0.050, 0.168), M_WHITE)
kbox("补_控制器_前框", 0.0, -0.045, 0.090, (0.230, 0.008, 0.172), M_WHITE)
kbox("补_控制器_屏幕", 0.0, -0.051, 0.096, (0.204, 0.005, 0.134), M_MCGS)
kbox("补_控制器_屏内框", 0.0, -0.049, 0.096, (0.212, 0.004, 0.142), M_BLACK)
kbox("补_控制器_黑条", 0.0, -0.056, 0.020, (0.212, 0.007, 0.028), M_BLACK)
kbox("补_控制器_后盖", 0.0, 0.008, 0.088, (0.206, 0.010, 0.150), M_GREY)
kbox("补_控制器_接口", 0.046, 0.016, 0.060, (0.062, 0.016, 0.034), M_BLACK)
for i in range(3):
    kbox(f"补_控制器_端子{i}", 0.028 + i * 0.018, 0.026, 0.048, (0.012, 0.008, 0.026), M_GREEN)
kbox("补_控制器_脚前", -0.086, -0.040, 0.004, (0.026, 0.014, 0.008), M_BLACK)
kbox("补_控制器_脚后", -0.086, 0.014, 0.004, (0.026, 0.014, 0.008), M_BLACK)
_py, _pz = _kpt(0.030, 0.050)
tube("补_控制器_电缆", [(KX + 0.070, _py, _pz),
                     (KX + 0.104, _py + 0.036, TABLE + 0.020),
                     (KX + 0.120, _py + 0.062, TABLE + 0.006)], 0.0045, M_BLACK)

# ============ 10. 白色 U 形定位座（已在第 7 轮按实拍取消，避免与料槽相压） ============

# ============ 11. 加热台（白色机身 + 米色加热板 + 红色 LED 温控显示，按实拍） ============
HX2, HY2 = 0.508, -1.318
box("补_加热台_底板", (HX2, HY2, TABLE + 0.004), (0.178, 0.178, 0.008), M_WHITE)
box("补_加热台_机身", (HX2, HY2, TABLE + 0.026), (0.166, 0.166, 0.036), M_WHITE)
for sx in (-1, 1):
    for sy in (-1, 1):
        cyl("补_加热台_脚", (HX2 + sx * 0.074, HY2 + sy * 0.074, TABLE + 0.004),
            0.010, 0.008, M_BLACK)
# 台面四周白围边（实拍：米色加热板嵌在白框里、略低于边框）
box("补_加热台_围边_前", (HX2, HY2 - 0.076, TABLE + 0.047), (0.166, 0.014, 0.012), M_WHITE)
box("补_加热台_围边_后", (HX2, HY2 + 0.076, TABLE + 0.047), (0.166, 0.014, 0.012), M_WHITE)
box("补_加热台_围边_左", (HX2 - 0.076, HY2, TABLE + 0.047), (0.014, 0.166, 0.012), M_WHITE)
box("补_加热台_围边_右", (HX2 + 0.076, HY2, TABLE + 0.047), (0.014, 0.166, 0.012), M_WHITE)
box("补_加热台_隔热层", (HX2, HY2, TABLE + 0.040), (0.150, 0.150, 0.008), M_TERM)
box("补_加热台_台面", (HX2, HY2, TABLE + 0.046), (0.142, 0.142, 0.008), M_HOTPLATE)
# 前面板：温控数码窗 + 三只键
box("补_加热台_面板", (HX2, HY2 - 0.085, TABLE + 0.022), (0.104, 0.006, 0.036), M_WHITE)
box("补_加热台_显示框", (HX2 - 0.018, HY2 - 0.089, TABLE + 0.028), (0.062, 0.005, 0.022), M_BLACK)
box("补_加热台_数码窗", (HX2 - 0.018, HY2 - 0.092, TABLE + 0.028), (0.052, 0.003, 0.014), M_LED)
for i in range(3):
    box(f"补_加热台_按键{i}", (HX2 + 0.034 + i * 0.016, HY2 - 0.089, TABLE + 0.020),
        (0.011, 0.005, 0.010), M_KEYPAD)
box("补_加热台_线盒", (HX2 + 0.092, HY2 + 0.030, TABLE + 0.018), (0.020, 0.030, 0.020), M_GREY)
tube("补_加热台_电缆", [(HX2 + 0.096, HY2 + 0.030, TABLE + 0.012),
                     (HX2 + 0.120, HY2 + 0.070, TABLE + 0.008),
                     (HX2 + 0.110, HY2 + 0.120, TABLE + 0.006)], 0.0045, M_BLACK)

# ============ 12. 电磁阀组（后左空位，黑色阀块 + 蓝色气管接头） ============
VX, VY = 0.340, -0.190
box("补_阀组_导轨", (VX, VY, TABLE + 0.040), (0.300, 0.052, 0.022), M_ALU)
for i in range(6):
    bx = VX - 0.105 + i * 0.042
    box(f"补_阀组_块{i}", (bx, VY, TABLE + 0.072), (0.036, 0.056, 0.048), M_BLACK)
    cyl(f"补_阀组_接头{i}", (bx, VY - 0.032, TABLE + 0.080), 0.006, 0.020, M_BLUE, axis='Y')
box("补_阀组_端板", (VX + 0.130, VY, TABLE + 0.072), (0.014, 0.056, 0.048), M_ALU)
box("补_阀组_线槽", (VX, VY - 0.052, TABLE + 0.020), (0.300, 0.026, 0.028), M_GREY)

# ============ 13. 接线盒（灰色电箱 + 绿色端子） ============
BX, BY, BZ = 0.960, -0.175, TABLE + 0.062
box("补_电箱", (BX, BY, BZ), (0.130, 0.075, 0.070), M_GREY)
box("补_电箱_盖", (BX, BY, BZ + 0.038), (0.134, 0.079, 0.008), M_ALU)
for i in range(4):
    box(f"补_电箱_端子{i}", (BX - 0.048 + i * 0.032, BY + 0.040, BZ - 0.018), (0.022, 0.010, 0.020), M_GREEN)

# ============ 14. 气动滑台工位（左侧前延伸台面上） ============
SX, SY, SZ = 0.108, -2.250, EXT + 0.139
box("补_气动台_底板", (SX, SY, SZ + 0.010), (0.135, 0.135, 0.020), M_ALU)
box("补_气动台_立管", (SX, SY, SZ + 0.235), (0.058, 0.058, 0.410), M_ALU)
box("补_气动台_立管盖", (SX, SY, SZ + 0.442), (0.062, 0.062, 0.014), M_ALU)
box("补_气动台_横缸", (SX - 0.070, SY, SZ + 0.452), (0.215, 0.050, 0.048), M_ALU)
box("补_气动台_缸端盖", (SX + 0.042, SY, SZ + 0.452), (0.018, 0.052, 0.050), M_BLACK)
for i, dx in enumerate((-0.030, -0.060)):
    cyl(f"补_气动台_接头{i}", (SX + dx, SY, SZ + 0.484), 0.008, 0.020, M_WHITE, axis='Z')
    cyl(f"补_气动台_接头帽{i}", (SX + dx, SY, SZ + 0.498), 0.010, 0.008, M_BLUE, axis='Z')
box("补_气动台_滑座", (SX, SY - 0.006, SZ + 0.155), (0.078, 0.072, 0.062), M_STEEL)
box("补_气动台_支臂", (SX - 0.062, SY, SZ + 0.155), (0.072, 0.030, 0.026), M_ALU)
box("补_气动台_叉架", (SX - 0.100, SY, SZ + 0.155), (0.022, 0.058, 0.020), M_STEEL)
box("补_气动台_导轨", (SX + 0.078, SY + 0.010, SZ + 0.020), (0.030, 0.095, 0.014), M_ALU)
for i in range(7):
    box(f"补_气动台_端子{i}", (SX + 0.078, SY + 0.050 - i * 0.016, SZ + 0.052), (0.026, 0.013, 0.048), M_TERM)
box("补_气动台_线束", (SX + 0.078, SY + 0.060, SZ + 0.090), (0.020, 0.020, 0.040), M_BLACK)
box("补_气动台_控制盒", (SX - 0.048, SY + 0.080, SZ + 0.045), (0.082, 0.058, 0.070), M_GREY)
box("补_气动台_盒面板", (SX - 0.048, SY + 0.112, SZ + 0.045), (0.076, 0.006, 0.062), M_ALU)
cyl("补_气动台_旋钮", (SX - 0.062, SY + 0.118, SZ + 0.030), 0.013, 0.014, M_BLACK, axis='Y')
box("补_气动台_指示灯", (SX - 0.076, SY + 0.116, SZ + 0.062), (0.008, 0.008, 0.008), M_GREEN)
# 蓝色相机夹座 + 黑色相机（实拍左侧那台设备上方的黑色传感器）
box("补_气动台_蓝夹座", (SX + 0.010, SY - 0.062, SZ + 0.560), (0.060, 0.050, 0.044), M_BLUE)
box("补_气动台_黑相机", (SX + 0.010, SY - 0.062, SZ + 0.516), (0.038, 0.038, 0.052), M_BLACK)
tube("补_气动台_波纹束", [(SX - 0.030, SY + 0.040, SZ + 0.470),
                       (SX + 0.060, SY + 0.062, SZ + 0.400),
                       (SX + 0.090, SY + 0.050, SZ + 0.250),
                       (SX + 0.062, SY + 0.070, SZ + 0.110),
                       (SX + 0.020, SY + 0.088, SZ + 0.060)], 0.013, M_BLACK)
for i, (a, b) in enumerate(((-0.030, 0.035), (-0.060, 0.050), (0.020, 0.070))):
    tube(f"补_气动台_蓝管{i}", [(SX + a, SY, SZ + 0.500),
                              (SX + a - 0.010, SY + b, SZ + 0.430),
                              (SX + a + 0.040, SY + b + 0.020, SZ + 0.330),
                              (SX + a + 0.070, SY + b - 0.010, SZ + 0.230)], 0.005, M_BLUE)

# ============ 15. 蓝色气动夹爪（接在机械臂末端，工具轴 -y） ============
TX, TY, TZ = 0.4605, -1.564, 1.768
o = cyl("补_夹爪_法兰", (TX, TY - 0.006, TZ), 0.0335, 0.012, M_STEEL, axis='Y')
smooth(o)
box("补_夹爪_过渡块", (TX, TY - 0.026, TZ), (0.050, 0.030, 0.050), M_STEEL)
box("补_夹爪_蓝色本体", (TX, TY - 0.063, TZ), (0.060, 0.046, 0.062), M_BLUE)
box("补_夹爪_导向块", (TX, TY - 0.093, TZ), (0.046, 0.014, 0.044), M_STEEL)
for s in (-1, 1):
    box(f"补_夹爪_指{s}", (TX + s * 0.022, TY - 0.109, TZ), (0.012, 0.026, 0.032), M_WHITE)
    box(f"补_夹爪_爪头{s}", (TX + s * 0.022, TY - 0.127, TZ), (0.013, 0.012, 0.028), M_BLACK)
cyl("补_夹爪_气管接头", (TX - 0.028, TY - 0.052, TZ + 0.032), 0.005, 0.020, M_BLUE, axis='Z')

# ============ 16. 三色信号灯（移到台面最后沿，贴着后框立柱安装） ============
LX, LY = 1.098, -0.140
box("补_三色灯_安装夹", (LX, LY + 0.028, TABLE + 0.011), (0.078, 0.098, 0.022), M_ALU)
box("补_三色灯_背夹", (LX, -0.100, TABLE + 0.034), (0.070, 0.016, 0.066), M_ALU)
for _dz in (0.020, 0.060):
    cyl(f"补_三色灯_夹螺栓{int(_dz*1000)}", (LX + 0.030, -0.088, TABLE + _dz), 0.006, 0.012, M_STEEL, axis='Y')
cyl("补_三色灯_底座", (LX, LY, TABLE + 0.034), 0.041, 0.024, M_BLACK)
cyl("补_三色灯_立柱", (LX, LY, TABLE + 0.212), 0.010, 0.420, M_ALU)
cyl("补_三色灯_绿", (LX, LY, TABLE + 0.444), 0.032, 0.048, M_GREEN)
cyl("补_三色灯_黄", (LX, LY, TABLE + 0.494), 0.032, 0.048, M_AMBER)
cyl("补_三色灯_红", (LX, LY, TABLE + 0.544), 0.032, 0.048, M_RED)
cyl("补_三色灯_顶盖", (LX, LY, TABLE + 0.573), 0.032, 0.010, M_BLACK)
tube("补_三色灯_电缆", [(LX, LY - 0.020, TABLE + 0.040),
                     (LX - 0.030, LY - 0.060, TABLE + 0.022),
                     (LX - 0.060, LY - 0.090, TABLE + 0.008)], 0.0045, M_BLACK)

# ============ 17. 黄色安全光幕条（立式，左前 + 右后，实拍同款黄黑条纹） ============
def light_bar(prefix, cx, cy, z0, h=0.300):
    box(f"补_{prefix}_立柱", (cx, cy, z0 - 0.030), (0.034, 0.034, 0.060), M_ALU)
    box(f"补_{prefix}_杆", (cx, cy, z0 + h / 2), (0.046, 0.028, h), M_AMBER)
    for i in range(4):
        box(f"补_{prefix}_黑条{i}", (cx, cy - 0.015, z0 + 0.040 + i * 0.072),
            (0.047, 0.004, 0.026), M_BLACK)
    cyl(f"补_{prefix}_顶接头", (cx, cy, z0 + h + 0.012), 0.010, 0.024, M_BLACK)


light_bar("光幕条_L", 0.085, -1.520, TABLE + 0.055)
light_bar("光幕条_R", 1.125, -0.620, TABLE + 0.055)

# ============ 18. 拖链 / 线缆束（从机器人底座右侧引到台面，避开两台白色台架） ============
chain("补_拖链", (0.640, -0.930, 0.985), (0.870, -1.000, 0.928),
      (0.760, -0.990, 1.000), 18, 0.032, 0.016, M_BLACK)
tube("补_主电缆", [(0.630, -0.930, 0.995), (0.720, -0.985, 0.978),
                 (0.800, -1.010, 0.950), (0.870, -1.010, 0.932)], 0.016, M_BLACK)

# ============ 19. 蓝色气管束（阀组 → 右侧工位） ============
for i in range(5):
    x0 = 0.245 + i * 0.040
    tube(f"补_气管{i}", [(x0, -0.208, 0.945),
                        (x0 + 0.006, -0.250, 1.005),
                        (x0 + 0.060, -0.285, 0.995),
                        (x0 + 0.085, -0.330, 0.940)], 0.0045, M_BLUE)
tube("补_绿气管", [(0.415, -0.190, 0.940), (0.440, -0.230, 1.025),
                  (0.480, -0.270, 1.005), (0.500, -0.310, 0.945)], 0.0055, M_GREEN)

# ============ 20. 安全光幕（框架内开口，保留） ============
box("补_光幕_幕板_后", (0.600, -0.105, 1.0645), (1.060, 0.006, 0.142), M_GLASS)
for i, xx in enumerate((0.085, 1.115)):
    box(f"补_光幕_夹_后{i}", (xx, -0.105, 1.0645), (0.026, 0.024, 0.170), M_BLACK)
box("补_光幕_幕板_侧", (0.035, -0.920, 1.0645), (0.006, 1.580, 0.142), M_GLASS)
for i, yy in enumerate((-0.165, -1.675)):
    box(f"补_光幕_夹_侧{i}", (0.035, yy, 1.0645), (0.024, 0.026, 0.170), M_BLACK)

print("=== 补全件:", len([o for o in bpy.data.objects if o.name.startswith("补_")]))
bpy.ops.wm.save_as_mainfile(filepath=SRC)

bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_apply=True,
                          export_materials='EXPORT', export_yup=True, export_animations=False)
print("=== 导出:", OUT_GLB)
