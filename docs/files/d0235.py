import bpy, os, json
from mathutils import Vector
from collections import defaultdict

BLEND = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks"

bpy.ops.wm.open_mainfile(filepath=BLEND)
meshes = [o for o in bpy.data.objects if o.type == 'MESH']

rects = []
for o in meshes:
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    mn = Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws)))
    mx = Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws)))
    rects.append(dict(o=o, name=o.name, mn=mn, mx=mx,
                      dim=(mx.x-mn.x, mx.y-mn.y, mx.z-mn.z),
                      faces=len(o.data.polygons)))

# ---- 1. 台面高度（两张台面板的顶面）----
TABLE_Z = 0.881
print("=== 台面参考高度 z =", TABLE_Z)

# ---- 2. 陷进台面的对象（底面低于台面 3mm 以上，且不是柜体/型材框架）----
big_names = {"GZTJXB.038", "GZTJXB.085", "GZTJXB.020", "GZTJXB.080", "GZTJXB.049", "GZTJXB.025",
             "GZTJXB.118", "GZTJXB.051", "GZTJXB.105", "GZTJXB.039", "GZTJXB.179"}
sunk, floating, ok = [], [], []
for r in rects:
    if r['name'] in big_names:
        continue
    bottom = r['mn'].z
    if bottom < TABLE_Z - 0.10 and r['mx'].z < TABLE_Z - 0.02:
        continue  # 完全在桌面以下（柜内/框架下部）
    if bottom < TABLE_Z - 0.004:
        sunk.append((round(TABLE_Z - bottom, 4), r))
    elif bottom > TABLE_Z + 0.012:
        floating.append((round(bottom - TABLE_Z, 4), r))

print(f"=== 陷入台面的对象 {len(sunk)} 个（按深度）")
for d, r in sorted(sunk, key=lambda t: t[0], reverse=True)[:20]:
    print(f"  深{d*1000:6.1f}mm  {r['name']:14s} bottomZ={r['mn'].z:.3f} dim=({r['dim'][0]:.3f},{r['dim'][1]:.3f},{r['dim'][2]:.3f})")

print(f"=== 悬空对象 {len(floating)} 个（底面高于台面 12mm 以上）")
for d, r in sorted(floating, key=lambda t: t[0], reverse=True)[:20]:
    print(f"  高{d*1000:6.1f}mm  {r['name']:14s} bottomZ={r['mn'].z:.3f} dim=({r['dim'][0]:.3f},{r['dim'][1]:.3f},{r['dim'][2]:.3f})")

# ---- 3. 重复/几乎重合的几何 ----
dups = []
for i in range(len(rects)):
    for j in range(i+1, len(rects)):
        a, b = rects[i], rects[j]
        if all(abs(a['mn'][k]-b['mn'][k]) < 0.002 and abs(a['mx'][k]-b['mx'][k]) < 0.002 for k in range(3)):
            if abs(a['faces'] - b['faces']) <= 2:
                dups.append((a['name'], b['name'], a['faces']))
print(f"=== 完全重合的重复对象 {len(dups)} 组")
for d in dups[:15]:
    print("   ", d)

# ---- 4. 超出整体轮廓 ----
print("=== 超出整体轮廓的对象（XY 越界 5mm 以上）")
for r in rects:
    if r['mn'].x < 0.001 - 0.005 or r['mx'].x > 1.272 + 0.005 or r['mn'].y < -2.349 - 0.005 or r['mx'].y > 0.0 + 0.005:
        print(f"   {r['name']:14s} min=({r['mn'].x:.3f},{r['mn'].y:.3f},{r['mn'].z:.3f}) max=({r['mx'].x:.3f},{r['mx'].y:.3f},{r['mx'].z:.3f})")

# ---- Workbench 渲染（清晰检视）----
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
sh = scene.display.shading
sh.light = 'STUDIO'
sh.color_type = 'MATERIAL'
sh.show_cavity = True
sh.cavity_type = 'BOTH'
sh.show_shadows = True
sh.show_object_outline = True
scene.render.resolution_x = 1300
scene.render.resolution_y = 900
scene.render.film_transparent = False
scene.display.render_aa = '8'

cam_data = bpy.data.cameras.new("Cam"); cam = bpy.data.objects.new("Cam", cam_data)
bpy.context.collection.objects.link(cam); scene.camera = cam
cam_data.lens = 42

shots = {
    "fx_iso":   (Vector((2.9, -3.6, 2.4)), Vector((0.63, -1.17, 0.95))),
    "fx_front": (Vector((0.8, -4.2, 1.5)), Vector((0.63, -1.15, 0.95))),
    "fx_top":   (Vector((0.64, -1.17, 4.2)), Vector((0.64, -1.17, 0.9))),
    "fx_left":  (Vector((-1.6, -1.5, 1.9)), Vector((0.45, -1.0, 0.95))),
    "fx_right": (Vector((2.6, -0.6, 1.9)), Vector((0.9, -1.6, 0.95))),
    "fx_close1": (Vector((1.9, -2.15, 1.75)), Vector((0.35, -0.75, 1.0))),
    "fx_close2": (Vector((1.5, -1.15, 1.9)), Vector((0.55, -1.85, 1.0))),
}
for name, (pos, tgt) in shots.items():
    cam.location = pos
    cam.rotation_euler = (tgt - pos).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = os.path.join(OUT, f"{name}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDERED", name)
