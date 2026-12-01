import bpy, math
import numpy as np
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
bpy.ops.wm.open_mainfile(filepath=SRC)
def fit(pts):
    pts=np.array(pts,dtype=float)
    if len(pts)<20: return None
    y=pts[:,0]; z=pts[:,1]
    A=np.c_[2*y,2*z,np.ones(len(y))]
    b=y*y+z*z
    try:
        cy,cz,c=np.linalg.lstsq(A,b,rcond=None)[0]
    except Exception: return None
    r=math.sqrt(max(c+cy*cy+cz*cz,0))
    res=np.mean((np.hypot(y-cy,z-cz)-r)**2)
    return cy,cz,r,res,len(pts)
def verts(o, xr=None, yr=None, zr=None):
    mw=o.matrix_world; out=[]
    for v in o.data.vertices:
        w=mw@v.co
        if xr and not (xr[0]<w.x<xr[1]): continue
        if yr and not (yr[0]<w.y<yr[1]): continue
        if zr and not (zr[0]<w.z<zr[1]): continue
        out.append((w.y,w.z))
    return out
print("=== 前臂 GZTJXB.173 后端面（y>-1.19）圆拟合")
for rng in [(-1.20,-1.10),(-1.19,-1.13),(-1.20,-1.16)]:
    f=fit(verts(bpy.data.objects['GZTJXB.173'], yr=rng))
    if f: print("   y%s -> 中心 y=%.4f z=%.4f r=%.4f 残差%.2e n=%d"%(rng,f[0],f[1],f[2],f[3],f[4]))
print("=== 肘部盖板 GZTJXB.132")
f=fit(verts(bpy.data.objects['GZTJXB.132']))
if f: print("   全件 -> y=%.4f z=%.4f r=%.4f 残差%.2e n=%d"%(f[0],f[1],f[2],f[3],f[4]))
print("=== 上臂 GZTJXB.211 肘部圆柱（y -1.20..-0.95, z 1.60..1.82）")
o=bpy.data.objects['GZTJXB.211']
for zr in [(1.60,1.82),(1.65,1.80),(1.66,1.76)]:
    f=fit(verts(o, yr=(-1.20,-0.95), zr=zr))
    if f: print("   z%s -> y=%.4f z=%.4f r=%.4f 残差%.2e n=%d"%(zr,f[0],f[1],f[2],f[3],f[4]))
print("=== GZTJXB.142（上臂/肘罩）肘部圆柱")
o2=bpy.data.objects['GZTJXB.142']
for yr in [(-1.20,-1.02),(-1.16,-1.05)]:
    f=fit(verts(o2, yr=yr, zr=(1.62,1.90)))
    if f: print("   y%s -> y=%.4f z=%.4f r=%.4f 残差%.2e n=%d"%(yr,f[0],f[1],f[2],f[3],f[4]))
