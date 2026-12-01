# -*- coding: utf-8 -*-
"""在当前 blend 里测量夹爪各件在 J6 局部坐标下的几何范围 + 物体位移。
用于判断"手指到底偏离了多少、在哪个方向"。"""
import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene
for fr in (1, 52):
    sc.frame_set(fr)
    bpy.context.view_layer.update()
    print(f"### frame {fr}")
    for o in sorted([x for x in bpy.data.objects if x.type == 'MESH' and x.name.startswith("补_夹爪")], key=lambda x: x.name):
        xs = [v.co.x for v in o.data.vertices]
        ys = [v.co.y for v in o.data.vertices]
        zs = [v.co.z for v in o.data.vertices]
        print(f"  {o.name:22s} localX {min(xs):+.4f}~{max(xs):+.4f}  Y {min(ys):+.4f}~{max(ys):+.4f}  Z {min(zs):+.4f}~{max(zs):+.4f}   loc{tuple(round(v,4) for v in o.location)}")
