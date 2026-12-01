import bpy, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend")
print("=== y < -1.45 的部件（腕部末端区域）")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    if mn.y < -1.42 and mx.z > 1.5:
        rows.append((mn.y, o.name, mn, mx, len(o.data.polygons)))
for my,n,mn,mx,nf in sorted(rows):
    print("  %-14s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f] faces=%d" % (n,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z,nf))
print("=== 最末端部件顶点的圆拟合（求法兰半径/圆心）")
o = min(rows, key=lambda r: r[0])[1] if rows else None
if o:
    ob = bpy.data.objects[o]
    vs=[ob.matrix_world @ v.co for v in ob.data.vertices]
    print("  末端件:", o, " verts:", len(vs))
    cx=sum(v.x for v in vs)/len(vs); cz=sum(v.z for v in vs)/len(vs)
    rad=sorted(math.hypot(v.x-cx, v.z-cz) for v in vs)
    print("  圆心=(%.3f, %.3f)  半径 min=%.4f 中位=%.4f max=%.4f" % (cx,cz,rad[0],rad[len(rad)//2],rad[-1]))
