import bpy, json
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
grp = {}
for o in bpy.data.objects:
    if o.type!='MESH' or not o.name.startswith('GZTJXB'): continue
    p = o.parent
    g = p.name if p else 'NONE'
    grp.setdefault(g, []).append(o)
print("### 旧模型父级分组:")
for g, obs in sorted(grp.items()):
    mn=[1e9]*3; mx=[-1e9]*3
    for o in obs:
        for c in o.bound_box:
            v=o.matrix_world @ Vector(c)
            for i in range(3):
                mn[i]=min(mn[i],v[i]); mx[i]=max(mx[i],v[i])
    print(f"  {g:14s} n={len(obs):3d}  x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}")
print("### 台面/常量")
for n in ('补_台面','补_桌面','补_台板'):
    o=bpy.data.objects.get(n)
    if o: print("  ", n, [round(v,3) for v in o.matrix_world.translation])
