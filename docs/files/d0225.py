import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
def bb(objs):
    mn=[1e9]*3; mx=[-1e9]*3
    for o in objs:
        for c in o.bound_box:
            v=o.matrix_world @ Vector(c)
            for i in range(3):
                mn[i]=min(mn[i],v[i]); mx[i]=max(mx[i],v[i])
    return mn,mx
allm=[o for o in bpy.data.objects if o.type=='MESH']
orig=[o for o in allm if o.name.startswith('GZTJXB')]
sup=[o for o in allm if o.name.startswith('补_')]
jr=[o for o in allm if o.name.startswith('关节_')]
for tag,g in (('原始CAD',orig),('补件',sup),('骨架件',jr),('全部',allm)):
    mn,mx=bb(g)
    print(f"### {tag} n={len(g)} min={[round(v,4) for v in mn]} max={[round(v,4) for v in mx]} size={[round(mx[i]-mn[i],4) for i in range(3)]}")
# 台面高度：找补_台面
for n in ('补_台面','补_桌面'):
    o=bpy.data.objects.get(n)
    if o:
        mn,mx=bb([o]); print(f"### {n} z {round(mn[2],4)} ~ {round(mx[2],4)}  x {round(mn[0],3)}~{round(mx[0],3)} y {round(mn[1],3)}~{round(mx[1],3)}")
# 空物体（枢轴）
for n in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'):
    o=bpy.data.objects.get(n)
    if o: print(f"### {n} at {[round(v,4) for v in o.matrix_world.translation]}")
