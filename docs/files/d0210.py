# -*- coding: utf-8 -*-
import bpy, numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()
o=bpy.data.objects['工作台_台面04']
mw=o.matrix_world
vs=np.array([ (mw @ v.co)[:] for v in o.data.vertices ])
print("### 台面04 顶点", len(vs))
print("### 整体", vs.min(0), vs.max(0))
top=vs[vs[:,2] > 0.845]
print("### z>0.845 顶点", len(top))
if len(top):
    print("### 顶面范围 x %.4f~%.4f  y %.4f~%.4f  z %.4f~%.4f" % (
        top[:,0].min(), top[:,0].max(), top[:,1].min(), top[:,1].max(), top[:,2].min(), top[:,2].max()))
# 取 z 最高的那批
zmax = vs[:,2].max()
hi = vs[vs[:,2] > zmax-0.002]
print("### 最高面 z=%.4f 顶点%d  x %.4f~%.4f  y %.4f~%.4f" % (zmax, len(hi), hi[:,0].min(), hi[:,0].max(), hi[:,1].min(), hi[:,1].max()))
# 沿 y 每隔 50mm 取最高 z，看带面是否平直
print("### 沿 y 的顶面剖面（y, 该处最高z, x范围）")
for y0 in np.arange(-1.86, -1.10, 0.06):
    m = (vs[:,1] >= y0) & (vs[:,1] < y0+0.06)
    if not m.any(): continue
    seg = vs[m]
    zm = seg[:,2].max()
    hseg = seg[seg[:,2] > zm-0.002]
    print("   y%+.2f  zmax %.4f  x %.3f~%.3f" % (y0, zm, hseg[:,0].min(), hseg[:,0].max()))
