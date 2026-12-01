# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading
sh.light='FLAT'; sh.color_type='OBJECT'; sh.show_shadows=False; sh.show_cavity=True
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.10,0.12,0.16)
sc.render.resolution_x=1100; sc.render.resolution_y=800
COL={
 '工作台_台面04':(0.95,0.15,0.15,1),   # 红：带面床体？
 '工作台_工装78':(0.10,0.80,0.25,1),   # 绿：带尾板
 '工作台_工装149':(0.15,0.45,1.0,1),   # 蓝：方块
 '工作台_工装140':(1.0,0.85,0.10,1),   # 黄：方块上的板
 '工件_绿块':(0.1,1.0,0.95,1),         # 青：工件
 '工作台_工装45':(1.0,0.35,0.85,1),    # 粉：左侧斜板
 '工作台_工装10':(1.0,0.6,0.1,1),      # 橙
}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    o.color=(0.62,0.62,0.65,1)
    if o.name in COL: o.color=COL[o.name]
    else: o.hide_render=True
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam; cd.lens=55
t=Vector((1.00,-1.42,0.86))
cam.location=Vector((0.42,-2.32,1.62))
cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/belt_id.png"
bpy.ops.render.render(write_still=True)
print("### done")
