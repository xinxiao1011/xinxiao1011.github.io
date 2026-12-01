import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

TZ0, TZ1 = 0.879, 1.00
X0, X1 = 0.00, 1.27
Y0, Y1 = -2.35, 0.00
NX, NY = 25, 47

grid = [[' '] * NX for _ in range(NY)]
big = []


def cell(x, y):
    ix = min(NX - 1, max(0, int((x - X0) / (X1 - X0) * NX)))
    iy = min(NY - 1, max(0, int((y - Y0) / (Y1 - Y0) * NY)))
    return ix, iy


for o in bpy.data.objects:
    if o.type != 'MESH' or o.name.startswith(("补_", "安全光幕", "光幕夹")):
        continue
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    if mx.z < TZ0 or mn.z > TZ1:
        continue
    d = mx - mn
    # 排除台面板、框架这类超大包围盒（它们不是台面上的"占位物"）
    if d.x * d.y > 0.20 or d.x > 0.9 or d.y > 0.9:
        continue
    nf = len(o.data.polygons)
    ch = '#' if (max(d.x, d.y) > 0.10 or nf > 5000) else '.'
    stepsx = max(1, int((mx.x - mn.x) / 0.02) + 1)
    stepsy = max(1, int((mx.y - mn.y) / 0.02) + 1)
    for i in range(stepsx):
        xx = mn.x + i * 0.02
        for j in range(stepsy):
            yy = mn.y + j * 0.02
            ix, iy = cell(xx, yy)
            if grid[iy][ix] == ' ' or ch == '#':
                grid[iy][ix] = ch
    if d.x > 0.12 and d.y > 0.12:
        big.append((o.name, mn, mx, d, nf))

print("=== 台面占用图  x: 0 -> 1.27 (25格) | y: 0 -> -2.35 向下 (47格)  '#'大件 '.'小件 ' '空")
print("       " + "".join(str(i % 10) for i in range(NX)))
for iy in range(NY):
    y = Y0 + (iy + 0.5) * (Y1 - Y0) / NY
    print(f"y={y:6.2f} " + "".join(grid[iy]))

print("=== 台面大件")
big.sort(key=lambda t: (t[1].y, t[1].x))
for name, mn, mx, d, nf in big:
    print(f"  {name:14s} x={mn.x:.2f}~{mx.x:.2f} y={mn.y:.2f}~{mx.y:.2f} z={mn.z:.2f}~{mx.z:.2f} f={nf}")
print("=== 大件数:", len(big))
