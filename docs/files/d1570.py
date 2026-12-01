import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend")
CELL = 0.05
X0, X1 = 0.06, 1.15
Y0, Y1 = -1.74, -0.09
nx = int((X1-X0)/CELL); ny = int((Y1-Y0)/CELL)
occ = [[0]*nx for _ in range(ny)]
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    if o.name.startswith(('补_HMI','补_加热台','补_料槽','补_成品件')): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    if mx.z < 0.89 or mn.z > 0.99: continue      # 只看贴近台面的东西
    if mx.x-mn.x > 0.55 and mx.y-mn.y > 0.55: continue
    for j in range(ny):
        cy = Y0 + (j+0.5)*CELL
        if not (mn.y-0.005 <= cy <= mx.y+0.005): continue
        for i in range(nx):
            cx = X0 + (i+0.5)*CELL
            if mn.x-0.005 <= cx <= mx.x+0.005:
                occ[j][i] = 1
print("=== 台面占用图（# 有物, . 空）每格 5cm，横轴 x 0.06->1.15，纵轴 y -1.74->-0.09")
print("      " + "".join(str(i//10 % 10) for i in range(nx)))
for j in range(ny):
    label = Y0 + j*CELL
    print("%6.2f %s" % (label, "".join("#" if occ[j][i] else "." for i in range(nx))))
