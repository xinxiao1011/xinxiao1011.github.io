import bpy, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend")
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    cx=(mn.x+mx.x)/2; cz=(mn.z+mx.z)/2
    if 0.33<cx<0.60 and 1.65<cz<1.92 and mn.y<-1.20 and mn.x>0.30:
        rows.append((mn.y,o.name,mn,mx,len(o.data.polygons)))
for my,n,mn,mx,nf in sorted(rows):
    print("  %-14s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f] f=%d" % (n,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z,nf))
