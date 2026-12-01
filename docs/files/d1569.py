import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend")
for nm in ('GZTJXB.008','GZTJXB.010','GZTJXB.030','GZTJXB.020'):
    o = bpy.data.objects.get(nm)
    if not o: continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    print("%-12s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (nm,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z))
# 台面 (0.06~1.15, -1.74~-0.09) 上按 5cm 网格统计占用高度
print("=== 台面占用（z 0.88~0.95 高度内的部件，按 0.1m 网格）")
grid = {}
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith(('补_HMI','补_加热台')): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    if mx.z < 0.885 or mn.z > 0.96: continue
    if mx.x-mn.x > 0.6 or mx.y-mn.y > 0.6: continue
    for ix in range(6, 115, 8):
        for iy in range(-174, -9, 8):
            cx = ix/100.0; cy = iy/100.0
            if mn.x-0.01 <= cx <= mx.x+0.01 and mn.y-0.01 <= cy <= mx.y+0.01:
                grid[(ix,iy)] = grid.get((ix,iy),0)+1
rows=[]
for iy in range(-9, -175, -8):
    line = ""
    for ix in range(6, 115, 8):
        line += ("#" if grid.get((ix,iy)) else ".")
    rows.append("%4d %s" % (iy, line))
print("      x: 0.06 -> 1.14 (每列 8cm)")
for r in rows: print(r)
