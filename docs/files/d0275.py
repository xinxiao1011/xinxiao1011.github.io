import bpy, numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
# 立杆中心线（由 bbox 估计）
o=bpy.data.objects["工作台_工装66"]
ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
cx=(min(v.x for v in ws)+max(v.x for v in ws))/2
cy=(min(v.y for v in ws)+max(v.y for v in ws))/2
print(f"### 立杆 bbox 中心 ({cx:.3f},{cy:.3f})  z {min(v.z for v in ws):.2f}~{max(v.z for v in ws):.2f}")

def wpts(o):
    me=o.data; k=len(me.vertices)
    co=np.empty(k*3); me.vertices.foreach_get("co",co); co=co.reshape(k,3)
    M=np.array(o.matrix_world); return (M[:3,:3]@co.T).T+M[:3,3]

arm=[o for o in bpy.data.objects if o.type=='MESH' and o.parent and o.parent.name.startswith("RIG_")]
best=(9,None,None)
for f in range(1,241,2):
    sc.frame_set(f); bpy.context.view_layer.update()
    for a in arm:
        P=wpts(a)
        m=(P[:,2]>0.86)&(P[:,2]<1.34)
        if not m.any(): continue
        P=P[m]
        d=np.hypot(P[:,0]-cx, P[:,1]-cy).min()
        if d<best[0]: best=(float(d), f, a.name)
print(f"### 机械臂到立杆轴线最小水平距离 {best[0]*1000:.0f}mm  @f{best[1]} {best[2]}")
