# -*- coding: utf-8 -*-
"""分别渲染：仅主体件 / 仅小件，判断重复与缺失。"""
import bpy, os, sys
from mathutils import Vector

OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
SCENE = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/stl_scene.blend"
mode = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "main"

bpy.ops.wm.open_mainfile(filepath=SCENE)
sc = bpy.context.scene
objs = [o for o in bpy.data.objects if o.type == 'MESH']
big = max(objs, key=lambda o: len(o.data.polygons))
for o in objs:
    if mode == "main":
        o.hide_render = o is not big
    else:
        o.hide_render = o is big
print("### 主体", big.name, len(big.data.polygons))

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
    "iso":  ((2.35, -3.10, 2.10), (0.63, -1.18, 0.90), None),
    "front": ((0.63, -3.95, 1.05), (0.63, -1.18, 0.95), None),
    "back": ((0.63, 1.40, 1.30), (0.63, -1.18, 0.85), None),
    "top":  ((0.63, -1.14, 3.60), (0.63, -1.18, 0.90), 2.75),
}
for k, (pos, tgt, os_) in SHOTS.items():
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    if os_:
        cd.type = 'ORTHO'; cd.ortho_scale = os_
    else:
        cd.type = 'PERSP'
    sc.render.filepath = os.path.join(OUT, f"only{mode}_{k}.png")
    bpy.ops.render.render(write_still=True)
    print("###", mode, k)
