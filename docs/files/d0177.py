"""生成低模 LOD：静态件与机械臂分别按比例塌陷，小件保留（避免破坏细节）
用于弱 GPU / 软件渲染环境，几何减面但不改变任何装配位置与动画"""
import bpy, time

SRC = r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend"
OUT_GLB = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench_lite_stl.glb"

bpy.ops.wm.open_mainfile(filepath=SRC)

arm = set()
for g in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6'):
    e = bpy.data.objects.get(g)
    if e:
        for ch in e.children:
            arm.add(ch.name)
            for sub in ch.children:
                arm.add(sub.name)

def tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)

before = after = 0
n_dec = 0
t0 = time.time()
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        continue
    n = tris(o)
    before += n
    if n < 200:                      # 小件（螺钉/接头）不动，避免塌成碎片
        after += n
        continue
    if o.name.startswith("关节_"):   # 肘部轴承座保持圆滑，不参与减面
        after += n
        continue
    if o.name in arm:
        ratio = 0.42 if n >= 2000 else 0.35
    else:
        ratio = 0.13 if n >= 2000 else 0.40
    md = o.modifiers.new("LOD", 'DECIMATE')
    md.decimate_type = 'COLLAPSE'
    md.ratio = ratio
    md.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    try:
        bpy.ops.object.modifier_apply(modifier=md.name)
        n_dec += 1
    except Exception as ex:
        o.modifiers.remove(md)
    after += tris(o)

print("=== LOD 减面: %d 件  三角面 %d -> %d  (%.1f%%)  用时 %.0fs"
      % (n_dec, before, after, 100.0 * after / max(before, 1), time.time() - t0))

bpy.ops.export_scene.gltf(
    filepath=OUT_GLB, export_format='GLB', export_apply=True,
    export_animations=True, export_animation_mode='SCENE',
    export_yup=True, export_frame_range=True, export_force_sampling=True, export_extras=False, export_cameras=False, export_lights=False)
print("=== 导出:", OUT_GLB)
