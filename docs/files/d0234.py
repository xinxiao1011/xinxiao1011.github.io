import bpy, math
from mathutils import Vector
ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=ANIM)
def grp(o):
    p=o.parent
    while p:
        if p.name.startswith("RIG_"): return p.name[4:]
        p=p.parent
    return "-"
def big_faces(o, minarea=0.0015):
    mw=o.matrix_world; out=[]
    for p in o.data.polygons:
        n=(mw.to_3x3()@p.normal).normalized()
        a=p.area
        if a<minarea: continue
        c=mw@p.center
        out.append((a,c,n,len(p.vertices)))
    out.sort(key=lambda r:-r[0])
    return out
for nm in ("GZTJXB.173","GZTJXB.132","GZTJXB.142","GZTJXB.211"):
    o=bpy.data.objects.get(nm)
    if not o: continue
    print("=== %s (%s) 面数%d"%(nm,grp(o),len(o.data.polygons)))
    for a,c,n,nv in big_faces(o)[:8]:
        print("   面积%.5f 中心(%.3f,%.3f,%.3f) 法向(%.2f,%.2f,%.2f) %d边"%(a,c.x,c.y,c.z,n.x,n.y,n.z,nv))
