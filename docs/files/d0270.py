import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def bbw(n):
    o=bpy.data.objects[n]
    return [o.matrix_world @ Vector(c) for c in o.bound_box]
def ctri(n):
    ws=bbw(n); return sum(ws, Vector())/8
for fr in (48,52,130):
    sc.frame_set(fr); bpy.context.view_layer.update()
    a=(ctri("补_夹爪_指1")-ctri("补_夹爪_指-1")); a.z=0; a.normalize()
    def span(n):
        p=[v.dot(a) for v in bbw(n)]; return min(p), max(p)
    s1=span("补_夹爪_指1"); s2=span("补_夹爪_指-1"); sw=span("工件_绿块")
    print(f"### f{fr} 指1 {s1[0]:.4f}~{s1[1]:.4f}  指-1 {s2[0]:.4f}~{s2[1]:.4f}  工件 {sw[0]:.4f}~{sw[1]:.4f}")
    print(f"      内侧间隙：左 {sw[0]-s2[1]:+.4f}  右 {s1[0]-sw[1]:+.4f}   (正=空隙 负=重叠)")
    for n in ("补_夹爪_指1","补_夹爪_爪头1"):
        p=[v.dot(a) for v in bbw(n)]; print(f"      {n} 沿轴厚 {max(p)-min(p):.4f}")
