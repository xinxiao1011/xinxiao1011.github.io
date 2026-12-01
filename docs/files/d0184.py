import bpy, json, math
from mathutils import Vector

ANIM = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=ANIM)
sc = bpy.context.scene
sc.frame_set(1)
bpy.context.view_layer.update()

print("### REAR TALL OBJECTS (z_top>1.25, y_center>-0.55)")
rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    xs = [v.x for v in bb]; ys = [v.y for v in bb]; zs = [v.z for v in bb]
    cx = (min(xs)+max(xs))/2; cy = (min(ys)+max(ys))/2
    if max(zs) > 1.25 and cy > -0.55:
        rows.append((o.name, round(cx,3), round(cy,3), round(min(zs),3), round(max(zs),3),
                     round(max(xs)-min(xs),3), round(max(ys)-min(ys),3)))
rows.sort(key=lambda r: -r[4])
for r in rows:
    print("  ", r)

print("### ARMATURE J-PIVOTS")
for n in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'):
    o = bpy.data.objects.get(n)
    if o:
        print("  ", n, tuple(round(v,4) for v in o.matrix_world.translation))

print("### ELBOW PARTS")
for n in ('GZTJXB.142','GZTJXB.211','GZTJXB.132','关节_肘圆柱','RIG_J3'):
    o = bpy.data.objects.get(n)
    if not o:
        print("   MISS:", n); continue
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    print("  ", n, "x", round(min(v.x for v in bb),3), round(max(v.x for v in bb),3),
          "y", round(min(v.y for v in bb),3), round(max(v.y for v in bb),3),
          "z", round(min(v.z for v in bb),3), round(max(v.z for v in bb),3))

print("### 控制器/加热台/灯 位置")
for o in bpy.data.objects:
    if o.name.startswith(("补_控制器","补_三色灯","补_加热台","补_光幕条","补_立柱")):
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        print("  ", o.name, round((min(v.x for v in bb)+max(v.x for v in bb))/2,3),
              round((min(v.y for v in bb)+max(v.y for v in bb))/2,3),
              round(min(v.z for v in bb),3), round(max(v.z for v in bb),3))

# ---------- renders ----------
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0)
                break
for o in list(bpy.data.objects):
    if o.type in {'LIGHT', 'CAMERA'}:
        bpy.data.objects.remove(o, do_unlink=True)
cd = bpy.data.cameras.new("C"); cam = bpy.data.objects.new("C", cd)
sc.collection.objects.link(cam); sc.camera = cam
sc.render.engine = 'BLENDER_WORKBENCH'
sh = sc.display.shading; sh.light = 'STUDIO'; sh.color_type = 'MATERIAL'
sh.show_shadows = True; sh.show_cavity = True; sh.cavity_type = 'BOTH'
sc.render.image_settings.file_format = 'PNG'
sc.render.resolution_x, sc.render.resolution_y = 1100, 800


def shoot(name, loc, target, lens=60):
    cam.location = Vector(loc)
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cd.type = 'PERSP'; cd.lens = lens
    sc.render.filepath = OUT + name
    bpy.ops.render.render(write_still=True)
    print("=== shot", name)


# 后右角俯视（看后边框立柱）
shoot("d9_rear_top.png", (1.05, -0.75, 1.85), (1.05, -0.15, 0.90), 50)
# 后侧正看（从台面内侧往后看）
shoot("d9_rear_face.png", (1.02, -0.95, 1.15), (1.06, -0.09, 1.10), 55)
# 控制器区俯视
shoot("d9_ctrl_top.png", (1.00, -0.72, 1.55), (1.01, -0.50, 0.90), 55)
# 肘部：三个角度
j3 = bpy.data.objects['RIG_J3']
c = j3.matrix_world.translation.copy()
print("=== J3 world", tuple(round(v,4) for v in c))
for tag, off, lens in (("a", (0.62, 0.30, 0.06), 80), ("b", (0.55, -0.35, 0.10), 80), ("c", (0.10, 0.55, 0.22), 80)):
    cam.location = c + Vector(off)
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cd.type = 'PERSP'; cd.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = 900, 800
    sc.render.filepath = OUT + f"d9_elbow_{tag}.png"
    bpy.ops.render.render(write_still=True)
    print("=== shot elbow", tag)
