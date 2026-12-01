import bpy, numpy as np
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
ob = bpy.data.objects['BLK016'] if bpy.data.objects.get('BLK016') else None
if ob is None:
    ob = next(o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('工作台_台面'))
print("### 对象", ob.name, len(ob.data.polygons))
me = ob.data
n = len(me.vertices)
co = np.empty(n*3); me.vertices.foreach_get("co", co); co=co.reshape(n,3)
w = np.array([ (ob.matrix_world @ Vector(v))[:] for v in co ]) if False else co
from mathutils import Vector
M = np.array(ob.matrix_world)
w = (M[:3,:3] @ co.T).T + M[:3,3]
# 只看 z 0.95~1.35 的竖杆截面
m = (w[:,2]>0.95)&(w[:,2]<1.35)
P = w[m]
print("### 该高度带顶点", len(P))
# 按 40mm 网格聚类
key = np.round(P[:,:2]/0.04).astype(int)
uk, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
big = uk[cnt>150]
print("### 立柱候选（40mm 网格，>150 顶点）")
for k in big:
    print("   x=%.3f y=%.3f" % (k[0]*0.04, k[1]*0.04))
