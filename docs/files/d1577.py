import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
sc=bpy.context.scene
wp=bpy.data.objects.get('工件_绿块')
print("工件存在:", wp is not None)
for f in (1, 48, 96, 118, 132, 160):
    sc.frame_set(f); bpy.context.view_layer.update()
    p=wp.matrix_world.translation
    print("f%-4d 工件=(%.3f,%.3f,%.3f)" % (f,p.x,p.y,p.z))
# 料槽 V 底位置
for nm in ('补_料槽_黑_底板','补_料槽_白_底板','补_料槽_红_底板'):
    o=bpy.data.objects.get(nm)
    if o:
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        print("%-16s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (nm,
            min(v.x for v in ws),max(v.x for v in ws),min(v.y for v in ws),max(v.y for v in ws),
            min(v.z for v in ws),max(v.z for v in ws)))
