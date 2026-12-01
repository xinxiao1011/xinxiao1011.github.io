import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def zr(n):
    o=bpy.data.objects[n]; ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return min(v.z for v in ws), max(v.z for v in ws)
for fr in (48,52,60,120,130,132):
    sc.frame_set(fr); bpy.context.view_layer.update()
    a=zr("补_夹爪_爪头1"); b=zr("补_夹爪_指1"); w=zr("工件_绿块")
    print(f"### f{fr:3d} 爪头 z{a[0]:.3f}~{a[1]:.3f} 指 z{b[0]:.3f}~{b[1]:.3f} | 工件 z{w[0]:.3f}~{w[1]:.3f} | 夹持重叠 {min(b[1],w[1])-max(a[0],w[0]):.3f}")
