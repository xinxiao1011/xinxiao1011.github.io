import bpy, numpy as np
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def pts(n):
    o=bpy.data.objects[n]; me=o.data; k=len(me.vertices)
    co=np.empty(k*3); me.vertices.foreach_get("co",co); co=co.reshape(k,3)
    M=np.array(o.matrix_world); return (M[:3,:3]@co.T).T+M[:3,3]
for fr in (48,52,130):
    sc.frame_set(fr); bpy.context.view_layer.update()
    p1,p2,pw = pts("补_夹爪_指1"), pts("补_夹爪_指-1"), pts("工件_绿块")
    a=Vector((p1.mean(0)-p2.mean(0))); a.z=0; a=a.normalized(); av=np.array(a)
    s1=np.dot(p1,av); s2=np.dot(p2,av); sw=np.dot(pw,av)
    print(f"### f{fr} 指1 {s1.min():.4f}~{s1.max():.4f}  指-1 {s2.min():.4f}~{s2.max():.4f}  工件 {sw.min():.4f}~{sw.max():.4f}")
    print(f"      真实间隙 左 {sw.min()-s2.max():+.4f}  右 {s1.min()-sw.max():+.4f}")
