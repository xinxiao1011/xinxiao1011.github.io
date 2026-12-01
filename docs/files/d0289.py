import bpy, math, sys
from mathutils import Vector

SRC = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
sc.frame_set(1)

# 光
for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
world = bpy.data.worlds.get("QAW") or bpy.data.worlds.new("QAW")
sc.world = world
if world.node_tree:
    for n in world.node_tree.nodes:
        if n.type == 'BACKGROUND':
            n.inputs[0].default_value = (0.55, 0.57, 0.60, 1)
            n.inputs[1].default_value = 1.0

ld = bpy.data.lights.new("SUN", 'SUN')
ld.energy = 3.5
lo = bpy.data.objects.new("SUN", ld)
sc.collection.objects.link(lo)
lo.rotation_euler = (math.radians(38), math.radians(8), math.radians(40))

cam_d = bpy.data.cameras.new("C")
cam = bpy.data.objects.new("C", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
cam_d.type = 'ORTHO'
sc.render.engine = 'BLENDER_WORKBENCH'
sc.display.shading.light = 'STUDIO'
sc.display.shading.color_type = 'MATERIAL'
sc.display.shading.show_shadows = True
sc.display.shading.show_cavity = True
sc.render.film_transparent = False
sc.render.resolution_x = 1500
sc.render.resolution_y = 1500
sc.render.image_settings.file_format = 'PNG'

target = Vector((0.60, -1.00, 0.95))
VIEWS = {
    'TOP': (Vector((0.60, -1.00, 4.0)), 1.55),
    'ISO': (Vector((2.35, -2.95, 2.65)), 2.05),
    'FRONT': (Vector((0.60, -4.2, 1.35)), 2.05),
}
for name, (pos, ort) in VIEWS.items():
    cam.location = pos
    d = target - pos
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam_d.ortho_scale = ort
    sc.render.filepath = rf"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks\cur_{name}.png"
    bpy.ops.render.render(write_still=True)
    print("=== render", name)
