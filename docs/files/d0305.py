import bpy, math, os
from mathutils import Vector

OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

# 把 BSDF 基础色同步到视口色，Workbench 才能显示真实颜色
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    b = None
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            b = n
            break
    if b:
        c = b.inputs["Base Color"].default_value
        try:
            m.diffuse_color = (c[0] ** 0.4545, c[1] ** 0.4545, c[2] ** 0.4545, 1)
        except Exception:
            pass

sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'
sh.studio_light = 'paint.sl'
sh.color_type = 'MATERIAL'
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.show_shadows = True
sc.render.resolution_x = 1500
sc.render.resolution_y = 950
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.22, 0.24, 0.27)

cam_data = bpy.data.cameras.new("QC")
cam = bpy.data.objects.new("QC", cam_data)
sc.collection.objects.link(cam)
sc.camera = cam


def look_at(o, t):
    d = Vector(t) - o.location
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()


def shoot(name, pos, target, lens=50):
    cam.location = Vector(pos)
    cam_data.lens = lens
    look_at(cam, Vector(target))
    sc.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)


C = (0.60, -1.05, 1.05)
shoot("m_iso",   (2.30, -2.85, 2.35), C, 40)
shoot("m_ctrl",  (1.55, -1.55, 1.60), (0.95, -0.42, 1.02), 45)   # 控制岛
shoot("m_chute", (0.55, -2.05, 1.45), (0.26, -1.30, 0.95), 50)   # 料槽工作带
shoot("m_valve", (0.55, -1.35, 1.35), (0.19, -0.66, 0.93), 50)   # 阀组/气管
print("=== DONE")
