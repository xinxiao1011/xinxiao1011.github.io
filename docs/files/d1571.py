import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
for g in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'):
    e = bpy.data.objects.get(g)
    if not e:
        print("=== %s MISSING" % g); continue
    print("=== %s  世界位置=(%.3f,%.3f,%.3f)  子件=%d" % (g, e.matrix_world.translation.x, e.matrix_world.translation.y, e.matrix_world.translation.z, len(e.children)))
    for ch in e.children:
        n = len(ch.data.polygons) if ch.type=='MESH' else -1
        c = ch.matrix_world.translation
        ws = [ch.matrix_world @ Vector(v) for v in ch.bound_box]
        mn = min(w.z for w in ws); mx = max(w.z for w in ws)
        print("    %-22s z[%.3f,%.3f] c=(%.2f,%.2f,%.2f) faces=%d" % (ch.name, mn, mx, c.x, c.y, c.z, n))
