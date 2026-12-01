import bpy, math, os
from mathutils import Vector

OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.color_type = 'OBJECT'
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sc.render.resolution_x = 1400
sc.render.resolution_y = 900
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.16, 0.17, 0.19)

PALETTE = {
    "传送带": (1.0, 0.15, 0.15),      # 红
    "三色灯": (1.0, 0.85, 0.0),      # 黄
    "HMI": (0.1, 0.5, 1.0),          # 蓝
    "按键板A": (0.15, 0.9, 0.3),     # 绿
    "按键板B": (0.9, 0.3, 0.9),      # 品红
    "料槽1": (1.0, 0.5, 0.0),        # 橙
    "料槽2": (0.5, 0.25, 0.9),       # 紫
    "电子秤": (0.0, 0.9, 0.9),       # 青
    "相机": (0.6, 1.0, 0.1),         # 黄绿
    "夹爪": (0.0, 0.65, 1.0),        # 亮蓝
    "方块": (0.9, 0.9, 0.9),         # 白
    "工件": (1.0, 0.4, 0.6),         # 粉
}

for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    o.color = (0.55, 0.56, 0.58, 1)   # 原件灰
    n = o.name
    if n.startswith("补_"):
        hit = None
        for k, c in PALETTE.items():
            if k in n:
                hit = c
                break
        o.color = (*(hit or (0.95, 0.95, 0.95)), 1)
    elif n.startswith("安全光幕") or n.startswith("光幕夹"):
        o.color = (1.0, 0.95, 0.2, 1)

cam_data = bpy.data.cameras.new("QC")
cam = bpy.data.objects.new("QC", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam


def look_at(obj, target):
    d = target - obj.location
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def shoot(name, pos, target, lens=50):
    cam.location = Vector(pos)
    cam_data.lens = lens
    look_at(cam, Vector(target))
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)


# 桌子中心
C = (0.635, -1.175, 1.10)
shoot("p_iso",   (C[0] + 2.1, C[1] - 2.3, 2.9), C, 46)
shoot("p_front", (C[0] + 0.02, C[1] - 3.5, 1.55), (C[0], C[1], 1.05), 52)
shoot("p_top",   (C[0] + 0.01, C[1] - 0.02, 3.6), (C[0], C[1], 1.0), 40)
shoot("p_arm",   (C[0] + 1.3, C[1] - 1.2, 2.1), (0.47, -1.05, 1.55), 55)
print("=== DONE")
