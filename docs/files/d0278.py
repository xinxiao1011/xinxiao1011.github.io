import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def bb(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return ([min(v[i] for v in ws) for i in range(3)],[max(v[i] for v in ws) for i in range(3)])
for fr in (1,52,120):
    sc.frame_set(fr); bpy.context.view_layer.update()
    j6=bpy.data.objects['RIG_J6'].matrix_world.copy()
    inv=j6.inverted()
    out={}
    for n in ('补_夹爪_指-1','补_夹爪_指1','补_夹爪_导向块','补_夹爪_蓝色本体','工件_绿块'):
        o=bpy.data.objects.get(n)
        if not o: continue
        mn,mx=bb(o)
        # 转回 J6 局部
        pts=[inv @ Vector((x,y,z)) for x in (mn[0],mx[0]) for y in (mn[1],mx[1]) for z in (mn[2],mx[2])]
        lx=[p.x for p in pts]; ly=[p.y for p in pts]; lz=[p.z for p in pts]
        out[n]=(min(lx),max(lx),min(ly),max(ly),min(lz),max(lz))
    print(f"### frame {fr}")
    for n,v in out.items():
        print(f"   {n:18s} X{v[0]:+.4f}~{v[1]:+.4f}  Y{v[2]:+.4f}~{v[3]:+.4f}  Z{v[4]:+.4f}~{v[5]:+.4f}")
    if '工件_绿块' in out:
        p=out['工件_绿块']; a=out['补_夹爪_指-1']; b=out['补_夹爪_指1']
        print(f"   左间隙 {(a[0]-p[1])*1000:+.1f}mm   右间隙 {(p[0]-b[1])*1000:+.1f}mm")
        g=out['补_夹爪_导向块']
        print(f"   工件顶 vs 导向块底 {(g[2]-p[3])*1000:+.1f}mm")
