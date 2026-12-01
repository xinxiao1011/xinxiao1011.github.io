# -*- coding: utf-8 -*-
"""单独渲染指定块（隐藏其余），用于识别部件。用法：blender -b -P solo4.py -- BLK000 BLK033"""
import bpy, os, sys
from mathutils import Vector

BLEND = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl4_blocks.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
names = [a for a in sys.argv[sys.argv.index("--") + 1:]] if "--" in sys.argv else ["BLK000"]

bpy.ops.wm.open_mainfile(filepath=BLEND)
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sh.show_object_outline = True
sc.world = sc.world or bpy.data.worlds.new("W")
sc.world.color = (0.60, 0.62, 0.66)
sc.render.resolution_x = 900; sc.render.resolution_y = 680
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam; cd.lens = 50

for nm in names:
    ob = bpy.data.objects.get(nm)
    if not ob:
        print("### 无此块", nm); continue
    for o in bpy.data.objects:
        if o.type == 'MESH':
            o.hide_render = (o.name != nm)
    ws = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    ctr = sum(ws, Vector()) / 8
    rad = max((v - ctr).length for v in ws)
    d = max(0.35, rad * 3.2)
    cam.location = ctr + Vector((d * 0.72, -d * 0.78, d * 0.55))
    cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f"solo_{nm}.png")
    bpy.ops.render.render(write_still=True)
    print("###", nm, "中心", [round(v, 3) for v in ctr], "尺寸",
          [round(max(v[i] for v in ws) - min(v[i] for v in ws), 3) for i in range(3)])
