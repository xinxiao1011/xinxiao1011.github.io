import bpy
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
arm = set()
for g in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'):
    e = bpy.data.objects.get(g)
    if e:
        for ch in e.children:
            arm.add(ch.name)
            for sub in ch.children:
                arm.add(sub.name)
arm.add('工件_绿块')
t_arm = t_static = 0
n_arm = n_static = 0
big = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    o.data.calc_loop_triangles()
    n = len(o.data.loop_triangles)
    if o.name in arm:
        t_arm += n; n_arm += 1
    else:
        t_static += n; n_static += 1
        big.append((n, o.name))
print("=== ARM %d parts %d tris" % (n_arm, t_arm))
print("=== STATIC %d parts %d tris" % (n_static, t_static))
print("=== TOTAL %d" % (t_arm + t_static))
print("=== TOP STATIC")
for n, nm in sorted(big, reverse=True)[:12]:
    print("   %7d  %s" % (n, nm))
