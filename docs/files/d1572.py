import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
def bb(prefix):
    mn = Vector((9,9,9)); mx = Vector((-9,-9,-9)); n=0
    for o in bpy.data.objects:
        if o.type!='MESH': continue
        if not o.name.startswith(prefix): continue
        for c in o.bound_box:
            w = o.matrix_world @ Vector(c)
            mn = Vector((min(mn.x,w.x),min(mn.y,w.y),min(mn.z,w.z)))
            mx = Vector((max(mx.x,w.x),max(mx.y,w.y),max(mx.z,w.z)))
        n+=1
    if n==0: return None
    return mn,mx,n
for p in ('补_三色灯塔','补_三色灯','补_按钮','补_接线盒','补_加热台','补_HMI','补_阀','补_传送带','补_料槽','补_气动台','补_电子秤'):
    r = bb(p)
    if r:
        mn,mx,n = r
        print("%-12s n=%-3d x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (p,n,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z))
print("=== 桌面板范围 ===")
r = bb('GZTJXB.020')
if r:
    mn,mx,n=r; print("GZTJXB.020 x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]"%(mn.x,mx.x,mn.y,mx.y,mn.z,mx.z))
