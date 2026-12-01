import bpy, math
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\\"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
sc.frame_set(1)
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cam_d = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
cam_d.type = 'ORTHO'
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'; sh.show_shadows = True
sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.resolution_x = 1000
sc.render.resolution_y = 1200
sc.render.image_settings.file_format = 'PNG'

# 目标：加热台 + 电子秤 区域，55° 斜俯视，画面略滚转
tgt = Vector((0.60, -1.32, 0.93))
dist = 1.6
ang = math.radians(55)
pos = Vector((tgt.x - 0.10, tgt.y - dist * math.cos(ang), tgt.z + dist * math.sin(ang)))
cam.location = pos
q = (tgt - pos).to_track_quat('-Z', 'Y')
cam.rotation_euler = q.to_euler()
cam.rotation_euler.rotate_axis('Z', math.radians(-18))
cam_d.ortho_scale = 0.62
sc.render.filepath = OUT + "m_heat_obl.png"
bpy.ops.render.render(write_still=True)
print("=== ok")
