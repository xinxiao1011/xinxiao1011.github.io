import bpy
from mathutils import Vector, Matrix
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
for n in ('J1','J2','J3','J5','J4','J6'):
    bpy.data.objects['RIG_'+n].rotation_euler=(0,0,0)
bpy.context.view_layer.update()
print("### 零位（J6 局部 = 世界，原点是 P4）")
for n in ("补_夹爪_法兰","补_夹爪_过渡块","补_夹爪_蓝色本体","补_夹爪_导向块","补_夹爪_指1","补_夹爪_爪头1"):
    o=bpy.data.objects[n]; ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    print(f"   {n:16s} x{min(v.x for v in ws):.3f}~{max(v.x for v in ws):.3f} "
          f"y{min(v.y for v in ws):.3f}~{max(v.y for v in ws):.3f} z{min(v.z for v in ws):.3f}~{max(v.z for v in ws):.3f}")
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(48); bpy.context.view_layer.update()
M=bpy.data.objects['RIG_J6'].matrix_world
print("### f48 J6 位置", [round(v,3) for v in M.translation])
for ax,vec in (("-y",(0,-1,0)),("-z",(0,0,-1))):
    d=(M.to_3x3() @ Vector(vec)).normalized()
    print(f"### J6 局部 {ax} 世界方向 {tuple(round(v,3) for v in d)}")
