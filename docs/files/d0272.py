import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def bb(n):
    o=bpy.data.objects.get(n)
    if not o: return None
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(v[i] for v in ws) for i in range(3)], [max(v[i] for v in ws) for i in range(3)]
for fr in (1,34,48,52,60,120,130,132,140):
    sc.frame_set(fr); bpy.context.view_layer.update()
    wp=bb("工件_绿块"); j6=bpy.data.objects['RIG_J6'].matrix_world.translation
    tip=bpy.data.objects['RIG_J6'].matrix_world @ Vector((0,-0.15,0))
    f1=bb("补_夹爪_指1"); f2=bb("补_夹爪_指-1")
    gap = abs((f1[0][0]+f1[1][0])/2 - (f2[0][0]+f2[1][0])/2) if f1 and f2 else 0
    ctr=[(wp[0][i]+wp[1][i])/2 for i in range(3)]
    print(f"### f{fr:3d} 工件中心 {[round(v,3) for v in ctr]} 底面z {wp[0][2]:.3f} | "
          f"工具尖 {[round(v,3) for v in tip]} | 偏差 {(Vector(ctr)-tip).length*1000:.0f}mm | 两指间距 {gap*1000:.0f}mm")
