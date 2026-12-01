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
sc.render.resolution_x=1100; sc.render.resolution_y=850
cd=bpy.data.cameras.new("V4"); cam=bpy.data.objects.new("V4",cd)
sc.collection.objects.link(cam); sc.camera=cam
SH={
 "v_light": ((1.55,-0.85,1.42),(1.10,-0.12,1.30),60),
 "v_hmi":   ((0.72,-1.35,1.32),(0.90,-0.45,0.98),58),
 "v_heat":  ((0.42,-0.72,1.85),(0.40,-1.32,0.90),50),
 "v_top2":  ((0.40,-1.32,2.75),(0.40,-1.32,0.90),35),
 "v_grip":  ((0.98,-1.62,1.62),(0.47,-1.42,1.42),72),
 "v_wide":  ((1.85,-2.85,2.25),(0.55,-1.15,1.05),40),
}
for f in (1, 60):
    sc.frame_set(f)
    for nm,(pos,tgt,lens) in SH.items():
        cam.location=Vector(pos); cd.lens=lens
        d=Vector(tgt)-cam.location
        cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=os.path.join(OUT,"%s_%03d.png"%(nm,f))
        bpy.ops.render.render(write_still=True)
        print("RENDERED",nm,f)
