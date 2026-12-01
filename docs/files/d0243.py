import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
def bb(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    return mn,mx
groups={}
for o in bpy.data.objects:
    if o.type!='MESH': continue
    n=o.name
    for key in ('补_传送带','补_料槽','补_电子秤','补_相机','补_气动台','补_三色灯','补_HMI','补_光幕','补_按钮'):
        if n.startswith(key):
            mn,mx=bb(o)
            g=groups.setdefault(key,[Vector((9,9,9)),Vector((-9,-9,-9))])
            g[0]=Vector((min(g[0].x,mn.x),min(g[0].y,mn.y),min(g[0].z,mn.z)))
            g[1]=Vector((max(g[1].x,mx.x),max(g[1].y,mx.y),max(g[1].z,mx.z)))
for k,(mn,mx) in groups.items():
    print(f"{k:10s} x[{mn.x:.3f},{mx.x:.3f}] y[{mn.y:.3f},{mx.y:.3f}] z[{mn.z:.3f},{mx.z:.3f}]")
# 台面与夹爪实际长度
for nm in ('GZTJXB.020','补_夹爪_法兰','补_夹爪_爪头1','补_夹爪_蓝色本体'):
    o=bpy.data.objects.get(nm)
    if o:
        mn,mx=bb(o); print(f"{nm:16s} x[{mn.x:.3f},{mx.x:.3f}] y[{mn.y:.3f},{mx.y:.3f}] z[{mn.z:.3f},{mx.z:.3f}]")
