import bpy, math
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
# 收集肘部区域顶点，按对象分组的 (y,z) 圆拟合（轴沿 X）
def fit_circle(pts):
    # 代数拟合 y^2+z^2 + D*y + E*z + F = 0
    n=len(pts)
    if n<10: return None
    Sy=Sz=Syy=Szz=Syz=Sy3=Sz3=Syz2=Sy2z=0.0
    for y,z in pts:
        Sy+=y; Sz+=z; Syy+=y*y; Szz+=z*z; Syz+=y*z
        Sy3+=y*y*y; Sz3+=z*z*z; Syz2+=y*z*z; Sy2z+=y*y*z
    # 解 (D,E,F)
    import numpy as np
    A=np.array([[Syy,Syz,Sy],[Syz,Szz,Sz],[Sy,Sz,n]],dtype=float)
    b=np.array([-(Sy3+Syz2), -(Sy2z+Sz3), -(Syy+Szz)],dtype=float)
    try:
        D,E,F=np.linalg.solve(A,b)
    except Exception:
        return None
    cy=-D/2; cz=-E/2
    r2=cy*cy+cz*cz-F
    if r2<=0: return None
    return cy,cz,math.sqrt(r2)
rows=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    mw=o.matrix_world
    pts=[]
    for v in o.data.vertices:
        w=mw@v.co
        if abs(w.x-0.46)<0.10 and -1.30<w.y<-0.80 and 1.58<w.z<1.90:
            pts.append((w.y,w.z))
    if len(pts)<40: continue
    fit=fit_circle(pts)
    if not fit: continue
    cy,cz,r=fit
    # 残差
    res=sum((math.hypot(y-cy,z-cz)-r)**2 for y,z in pts)/len(pts)
    rows.append((res,o.name,len(pts),cy,cz,r))
rows.sort()
print("=== 肘部区域圆拟合（按残差排序，残差小=强圆柱）")
for res,n,cnt,cy,cz,r in rows[:14]:
    print("   %-14s 点%5d  圆心 y=%.4f z=%.4f  r=%.4f  残差%.5f"%(n,cnt,cy,cz,r,res))
print("=== 肩部（z 1.20~1.35）")
rows2=[]
for o in bpy.data.objects:
    if o.type!='MESH': continue
    mw=o.matrix_world
    pts=[(mw@v.co)[1:] for v in o.data.vertices if abs((mw@v.co).x-0.46)<0.10 and 1.15<(mw@v.co).z<1.40]
    pts=[(p[0],p[1]) for p in pts]
    if len(pts)<40: continue
    fit=fit_circle(pts)
    if not fit: continue
    cy,cz,r=fit
    res=sum((math.hypot(y-cy,z-cz)-r)**2 for y,z in pts)/len(pts)
    rows2.append((res,o.name,len(pts),cy,cz,r))
rows2.sort()
for res,n,cnt,cy,cz,r in rows2[:6]:
    print("   %-14s 点%5d  圆心 y=%.4f z=%.4f  r=%.4f  残差%.5f"%(n,cnt,cy,cz,r,res))
