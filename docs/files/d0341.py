# -*- coding: utf-8 -*-
"""新模型块对齐到现有场景坐标系后渲染。"""
import bpy, os
from mathutils import Vector

BLK = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
DX, DY, DZ = 0.002, 0.010, 0.1726   # 台面 0.7084 -> 0.881，y/x 按外框对齐

bpy.ops.wm.open_mainfile(filepath=BLK)
sc = bpy.context.scene
for o in bpy.data.objects:
    if o.type == 'MESH':
        o.location = (o.location.x + DX, o.location.y + DY, o.location.z + DZ)

sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sh.show_object_outline = False
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.55, 0.58, 0.62)
sc.render.resolution_x = 1200; sc.render.resolution_y = 860
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 45

SHOTS = {
    "al_iso":   ((2.35, -3.10, 2.28), (0.63, -1.18, 1.07), None),
    "al_front": ((0.63, -3.95, 1.22), (0.63, -1.18, 1.12), None),
    "al_arm":   ((1.30, -2.10, 1.80), (0.46, -1.05, 1.50), None),
    "al_top":   ((0.63, -1.14, 3.78), (0.63, -1.18, 1.07), 2.75),
}
for k, (pos, tgt, os_) in SHOTS.items():
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    if os_:
        cd.type = 'ORTHO'; cd.ortho_scale = os_
    else:
        cd.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, k + ".png")
    bpy.ops.render.render(write_still=True)
    print("###", k)

bpy.ops.wm.save_as_mainfile(filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_blocks_aligned.blend")
print("### 已保存对齐版")
