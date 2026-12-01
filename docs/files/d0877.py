import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            c = n.inputs["Base Color"].default_value
            try: m.diffuse_color = (c[0]**0.4545, c[1]**0.4545, c[2]**0.4545, 1)
            except Exception: pass
            break
sc = bpy.context.scene
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading
sh.light='STUDIO'; sh.color_type='MATERIAL'; sh.show_cavity=True
sc.render.resolution_x=1100; sc.render.resolution_y=850
cd = bpy.data.cameras.new("V"); cam = bpy.data.objects.new("V", cd)
sc.collection.objects.link(cam); sc.camera = cam
SHOTS = {
  "rear":  ((1.55, -2.30, 1.90), (1.02, -0.20, 1.30), 50),
  "panel": ((0.95, -2.15, 1.75), (0.62, -0.72, 1.00), 55),
  "arm":   ((0.46, -2.55, 1.95), (0.46, -1.45, 1.55), 55),
  "armL":  ((1.75, -1.05, 1.75), (0.47, -1.42, 1.55), 60),
  "top":   ((0.60, -1.20, 3.30), (0.60, -1.20, 0.95), 40),
}
for f in (1, 60, 118):
    sc.frame_set(f)
    for nm,(pos,tgt,lens) in SHOTS.items():
        cam.location=Vector(pos); cd.lens=lens
        d=Vector(tgt)-cam.location
        cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(OUT,"L_%s_%03d.png"%(nm,f))
        bpy.ops.render.render(write_still=True)
        print("RENDERED",nm,f)
