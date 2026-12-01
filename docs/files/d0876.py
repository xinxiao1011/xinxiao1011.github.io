import bpy, os
from mathutils import Vector
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks"
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
for m in bpy.data.materials:
    if not m.use_nodes: continue
    for n in m.node_tree.nodes:
        if n.type=='BSDF_PRINCIPLED':
            c=n.inputs["Base Color"].default_value
            try: m.diffuse_color=(c[0]**0.4545,c[1]**0.4545,c[2]**0.4545,1)
            except Exception: pass
            break
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'; sh.show_cavity=True
sc.render.resolution_x=900; sc.render.resolution_y=900
cd=bpy.data.cameras.new("W"); cam=bpy.data.objects.new("W",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.frame_set(1); bpy.context.view_layer.update()
j4 = bpy.data.objects['RIG_J4']
P = j4.matrix_world.translation.copy()
print("=== J4 世界坐标 (%.3f, %.3f, %.3f)" % (P.x, P.y, P.z))
shots = {
  "w_side": (P + Vector((0.42, -0.30, 0.05)), 105),
  "w_back": (P + Vector((0.02, 0.55, 0.06)), 105),
  "w_low":  (P + Vector((0.35, -0.35, -0.30)), 100),
  "w_wide": (P + Vector((0.95, -0.85, 0.35)), 70),
}
for nm,(pos,lens) in shots.items():
    cam.location=pos; cd.lens=lens
    d=P-cam.location
    cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
    sc.render.filepath=os.path.join(OUT,nm+".png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED",nm)
