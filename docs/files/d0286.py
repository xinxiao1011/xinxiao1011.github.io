# -*- coding: utf-8 -*-
import bpy, os
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading
sh.light='FLAT'; sh.color_type='OBJECT'; sh.show_shadows=False; sh.show_cavity=False
sc.world=sc.world or bpy.data.worlds.new("W"); sc.world.color=(0.10,0.12,0.16)
sc.render.resolution_x=900; sc.render.resolution_y=900
sc.render.film_transparent=False
COL={'工作台_工装04':(1,0,0,1),'机械臂_大臂02':(0,1,0,1),'机械臂_大臂01':(0.1,0.3,1,1),
     '机械臂_前臂02':(1,1,0,1),'机械臂_腕部01':(1,0,1,1),'补_夹爪_蓝色本体':(0,1,1,1),
     '关节_肘圆柱':(1,0.5,0,1)}
for o in bpy.data.objects:
    if o.type=='MESH':
        o.color=(0.6,0.6,0.62,1)
        if o.name in COL: o.color=COL[o.name]
        if o.name.startswith(("工作台_台面","工作台_柜体","工作台_工装")) and o.name!='工作台_工装04':
            o.hide_render=True
cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam; cd.lens=60
t=Vector((0.45,-1.05,1.15))
cam.location=t+Vector((0.95,-1.25,0.62))
cam.rotation_euler=(t-cam.location).to_track_quat('-Z','Y').to_euler()
sc.render.filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/id_parts.png"
bpy.ops.render.render(write_still=True)
print("### done")
