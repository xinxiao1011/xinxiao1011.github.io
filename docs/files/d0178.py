import bpy, bmesh, math
from mathutils import Vector, Euler

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_v2.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)

# 清掉旧的补全件，便于重复执行
for o in list(bpy.data.objects):
    if o.name.startswith(("补_", "光幕夹_")):
        bpy.data.objects.remove(o, do_unlink=True)

COL = bpy.context.collection

# ---------------- 材质 ----------------
def mat(name, color, rough=0.45, metal=0.0, alpha=1.0, emit=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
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

M_ALU   = mat("补_铝型材", (0.78, 0.80, 0.82), 0.32, 0.85)
M_STEEL = mat("补_不锈钢", (0.72, 0.74, 0.76), 0.22, 0.95)
M_WHITE = mat("补_白色塑料", (0.93, 0.93, 0.94), 0.55)
M_BLACK = mat("补_黑色", (0.06, 0.06, 0.07), 0.62)
M_RUBBER= mat("补_皮带橡胶", (0.045, 0.045, 0.05), 0.85)
M_BLUE  = mat("补_蓝色", (0.12, 0.32, 0.82), 0.42)
M_RED   = mat("补_红色", (0.78, 0.10, 0.09), 0.45)
M_GREEN = mat("补_绿色", (0.10, 0.62, 0.22), 0.45)
M_AMBER = mat("补_黄色", (0.95, 0.62, 0.05), 0.45, 0, 1, 0.6)
M_SCREEN= mat("补_屏幕", (0.05, 0.07, 0.10), 0.15, 0.3)

# ---------------- 建模工具 ----------------
def box(name, center, size, material, rot=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    COL.objects.link(ob)
    ob.location = center
    ob.rotation_euler = Euler(rot)
    me.materials.append(material)
    return ob

def cyl(name, center, radius, depth, material, axis='Z', segs=24, rot=(0, 0, 0)):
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

TABLE = 0.881

# ================= 1. 传送带（照片正面黑色皮带 + 铝型材 + 端部电机） =================
CY, BELT_W = -0.235, 0.115
box("补_传送带_皮带", (0.56, CY, 0.930), (0.94, BELT_W, 0.012), M_RUBBER)
box("补_传送带_前梁", (0.56, CY - 0.082, 0.918), (1.0, 0.030, 0.048), M_ALU)
box("补_传送带_后梁", (0.56, CY + 0.082, 0.918), (1.0, 0.030, 0.048), M_ALU)
box("补_传送带_底座", (0.56, CY, 0.895), (0.98, 0.17, 0.016), M_ALU)
cyl("补_传送带_端辊A", (0.075, CY, 0.930), 0.030, 0.14, M_STEEL, axis='Y')
cyl("补_传送带_端辊B", (1.045, CY, 0.930), 0.030, 0.14, M_STEEL, axis='Y')
box("补_传送带_电机", (0.06, CY, 0.880), (0.10, 0.10, 0.075), M_BLACK)
for i, x in enumerate((0.18, 0.56, 0.94)):
    box(f"补_传送带_支腿{i}", (x, CY - 0.075, 0.905), (0.03, 0.03, 0.06), M_ALU)
    box(f"补_传送带_支腿{i}b", (x, CY + 0.075, 0.905), (0.03, 0.03, 0.06), M_ALU)

# ================= 2. 三色灯塔（照片右侧后部） =================
SX, SY = 1.045, -1.485
cyl("补_三色灯_立柱", (SX, SY, 1.03), 0.012, 0.30, M_ALU)
cyl("补_三色灯_底座", (SX, SY, 0.892), 0.045, 0.022, M_BLACK)
cyl("补_三色灯_红", (SX, SY, 1.245), 0.036, 0.055, M_RED)
cyl("补_三色灯_黄", (SX, SY, 1.188), 0.036, 0.055, M_AMBER)
cyl("补_三色灯_绿", (SX, SY, 1.131), 0.036, 0.055, M_GREEN)
cyl("补_三色灯_顶盖", (SX, SY, 1.278), 0.036, 0.012, M_BLACK)

# ================= 3. HMI 触摸屏（照片右下，MCGS 斜面屏） =================
HX, HY = 1.02, -0.29
box("补_HMI_机箱", (HX, HY, 0.965), (0.20, 0.17, 0.155), M_WHITE, rot=(math.radians(-22), 0, math.radians(-12)))
box("补_HMI_屏幕", (HX - 0.006, HY + 0.004, 1.020), (0.155, 0.115, 0.008), M_SCREEN,
    rot=(math.radians(-22), 0, math.radians(-12)))
box("补_HMI_底座", (HX, HY, 0.888), (0.21, 0.18, 0.014), M_WHITE)

# ================= 4. 按键面板 ×2（照片 A/C/H 方形按钮 + 黑色气缸） =================
def button_panel(prefix, cx, cy, rotz=0.0):
    box(f"补_{prefix}_白板", (cx, cy, 0.900), (0.26, 0.20, 0.016), M_WHITE, rot=(0, 0, rotz))
    marks = ['A', 'C', 'H']
    for i in range(3):
        for j in range(2):
            bx = cx - 0.075 + i * 0.075
            by = cy - 0.045 + j * 0.09
            box(f"补_{prefix}_键{i}{j}", (bx, by, 0.911), (0.038, 0.038, 0.008), M_BLACK, rot=(0, 0, rotz))
            cyl(f"补_{prefix}_气缸{i}{j}", (bx + 0.055, by, 0.918), 0.012, 0.028, M_BLACK)

button_panel("按键板A", 0.86, -1.02)
button_panel("按键板B", 0.86, -1.30)

# ================= 5. 红/绿工件方块（照片左下白板上的方块） =================
box("补_方块_白板", (0.62, -1.02, 0.897), (0.16, 0.20, 0.012), M_WHITE)
box("补_工件_红块", (0.62, -0.965, 0.930), (0.055, 0.055, 0.055), M_RED)
box("补_工件_绿块A", (0.62, -1.020, 0.930), (0.055, 0.055, 0.055), M_GREEN)
box("补_工件_绿块B", (0.62, -1.075, 0.930), (0.055, 0.055, 0.055), M_GREEN)

# ================= 6. 白色料槽 ×2（照片右前，U 形导轨） =================
def chute(prefix, cx, cy, length=0.62, width=0.075, rotz=0.0):
    box(f"补_{prefix}_底板", (cx, cy, 0.893), (length, width, 0.010), M_WHITE, rot=(0, 0, rotz))
    for s in (-1, 1):
        box(f"补_{prefix}_侧板{s}", (cx, cy + s * width / 2, 0.925), (length, 0.008, 0.055), M_WHITE, rot=(0, 0, rotz))
    for i in range(3):
        box(f"补_{prefix}_支脚{i}", (cx - length / 2 + 0.06 + i * (length - 0.12) / 2, cy, 0.888),
            (0.010, width, 0.012), M_WHITE, rot=(0, 0, rotz))

chute("料槽1", 0.72, -1.44)
chute("料槽2", 0.72, -1.55)

# ================= 7. 电子秤（照片中部带显示的小秤） =================
box("补_电子秤_底座", (0.40, -1.12, 0.902), (0.14, 0.13, 0.042), M_WHITE)
box("补_电子秤_秤盘", (0.40, -1.12, 0.928), (0.115, 0.105, 0.010), M_STEEL)
box("补_电子秤_显示", (0.40, -1.045, 0.918), (0.055, 0.006, 0.028), M_SCREEN)

# ================= 8. 工业相机（照片左侧立柱 + 蓝色支架） =================
CX, CYY = 0.26, -0.72
cyl("补_相机_立柱", (CX, CYY, 1.24), 0.016, 0.72, M_ALU)
cyl("补_相机_立柱座", (CX, CYY, 0.895), 0.040, 0.025, M_BLACK)
box("补_相机_悬臂", (CX + 0.10, CYY, 1.545), (0.22, 0.030, 0.026), M_ALU)
box("补_相机_蓝支架", (CX + 0.19, CYY, 1.505), (0.075, 0.075, 0.05), M_BLUE)
cyl("补_相机_机身", (CX + 0.19, CYY, 1.455), 0.026, 0.085, M_BLACK)
cyl("补_相机_镜头", (CX + 0.19, CYY, 1.405), 0.019, 0.030, M_STEEL)

# ================= 9. 蓝色气动夹爪（装在机械臂末端，可动画开合） =================
GX, GY, GZ = 0.462, -1.06, 1.845     # 末端法兰位置
box("补_夹爪_蓝色本体", (GX, GY, GZ + 0.028), (0.070, 0.055, 0.045), M_BLUE)
box("补_夹爪_法兰", (GX, GY, GZ + 0.002), (0.055, 0.055, 0.010), M_STEEL)
for s, nm in ((-1, "夹爪_指左"), (1, "夹爪_指右")):
    box(f"补_{nm}", (GX + s * 0.030, GY, GZ + 0.085), (0.012, 0.030, 0.075), M_WHITE)
    box(f"补_夹爪_爪头{s}", (GX + s * 0.030, GY, GZ + 0.128), (0.014, 0.028, 0.014), M_BLACK)
cyl("补_夹爪_气管接头", (GX - 0.040, GY + 0.030, GZ + 0.040), 0.006, 0.020, M_BLUE)

print("=== 补全件数量:", len([o for o in bpy.data.objects if o.name.startswith("补_")]))
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_apply=True,
                          export_materials='EXPORT', export_yup=True, export_animations=False)
print("=== 导出:", OUT_GLB)
