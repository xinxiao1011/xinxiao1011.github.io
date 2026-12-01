# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def cen(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    return [(mn[i]+mx[i])/2 for i in range(3)], mn, mx
names=['工件_绿块','工作台_工装149','工作台_工装140','补_夹爪_蓝色本体']
for fr in (1,20,40,52,80,120,140,200,240):
    sc.frame_set(fr); bpy.context.view_layer.update()
    line=f"### f{fr:3d}"
    for n in names:
        o=bpy.data.objects.get(n)
        if not o: continue
        c,mn,mx=cen(o)
        line+=f"  {n.split('_')[-1]}({c[0]:.3f},{c[1]:.3f},{c[2]:.3f})"
    print(line)
print("### 动画范围", sc.frame_start, sc.frame_end)
# 谁有动画
print("### 有动作的对象")
for o in bpy.data.objects:
    ad = o.animation_data
    if ad and (ad.action or ad.nla_tracks):
        print("   ", o.name)
