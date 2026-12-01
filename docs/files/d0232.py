import bpy, math
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
def grp(o):
    p=o.parent
    while p:
        if p.name.startswith("RIG_"): return p.name[4:]
        p=p.parent
    return "-"
def bb(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return (min(v.x for v in ws),max(v.x for v in ws),min(v.y for v in ws),max(v.y for v in ws),
            min(v.z for v in ws),max(v.z for v in ws))
print("=== 肘部附近对象（|x-0.46|<0.12, y -1.26..-0.90, z 1.60..1.86）")
for o in bpy.data.objects:
    if o.type!='MESH': continue
    a,b,c,d,e,f = bb(o)
    if d<-1.28 or c>-0.88 or f<1.58 or e>1.88: continue
    print("   %-14s %-3s x %.3f~%.3f y %.3f~%.3f z %.3f~%.3f  面%d"%(o.name,grp(o),a,b,c,d,e,f,len(o.data.polygons)))
print("=== 整组包围盒")
for g in ('J1','J2','J3','J4','J6'):
    xs=[];ys=[];zs=[]
    for o in bpy.data.objects:
        if o.type=='MESH' and grp(o)==g:
            a,b,c,d,e,f=bb(o); xs+=[a,b]; ys+=[c,d]; zs+=[e,f]
    if xs:
        print("   %-3s x %.3f~%.3f y %.3f~%.3f z %.3f~%.3f"%(g,min(xs),max(xs),min(ys),max(ys),min(zs),max(zs)))
