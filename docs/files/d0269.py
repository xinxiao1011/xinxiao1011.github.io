# 静态件"悬空"体检：每块的包围盒到最近邻块的距离，>40mm 的列出来复核
import bpy, math
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene; sc.frame_set(1)
dg = bpy.context.evaluated_depsgraph_get()
arm_pref = ('机械臂_', '补_夹爪', '关节_', 'RIG_')
boxes = []
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    if any(o.name.startswith(p) for p in arm_pref): continue
    oe = o.evaluated_get(dg); me = oe.to_mesh(); mw = oe.matrix_world
    vs = [mw @ v.co for v in me.vertices]
    xs = [v.x for v in vs]; ys = [v.y for v in vs]; zs = [v.z for v in vs]
    oe.to_mesh_clear()
    boxes.append((o.name, (min(xs), min(ys), min(zs)), (max(xs), max(ys), max(zs))))

def gap(a, b):
    d = 0.0
    for i in range(3):
        lo = max(a[1][i], b[1][i]); hi = min(a[2][i], b[2][i])
        if lo > hi: d += (lo - hi) ** 2
    return math.sqrt(d)

out = []
for i, a in enumerate(boxes):
    best = 1e9; who = ''
    for j, b in enumerate(boxes):
        if i == j: continue
        g = gap(a, b)
        if g < best: best = g; who = b[0]
    out.append((best, a[0], who))
out.sort(key=lambda t: -t[0])
for g, nm, who in out[:14]:
    print("GAP %.3f m  %-22s  最近: %s" % (g, nm, who))
