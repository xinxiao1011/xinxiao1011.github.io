import bpy, bmesh, math
from mathutils import Vector

FIXED = r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend"
OUT_GLB = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\bench_fixed.glb"

bpy.ops.wm.open_mainfile(filepath=FIXED)
scene = bpy.context.scene

# ---------------- 生成黄色安全光幕（对照实物图） ----------------
mat = bpy.data.materials.new("安全光幕_黄")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (1.0, 0.72, 0.02, 1)
bsdf.inputs["Roughness"].default_value = 0.35
bsdf.inputs["Metallic"].default_value = 0.0
if "Emission Color" in bsdf.inputs:
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.70, 0.05, 1)
    bsdf.inputs["Emission Strength"].default_value = 0.35
mat.blend_method = 'BLEND'

def add_panel(name, x, y0, y1, z0, z1, thick=0.004):
    """在两根横梁之间补一块竖直光幕板"""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= thick
        v.co.y *= (y1 - y0)
        v.co.z *= (z1 - z0)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = (x, (y0 + y1) / 2, (z0 + z1) / 2)
    me.materials.append(mat)
    return ob

# 依据模型自带的两根光幕横梁（z≈0.97 与 z≈1.16，y -1.72~-0.12）定位
panels = [
    add_panel("安全光幕_左", 0.035, -1.72, -0.13, 0.985, 1.145),
    add_panel("安全光幕_右", 0.870, -1.72, -0.13, 0.985, 1.145),
]
print("=== 新增光幕:", [p.name for p in panels])

# 光幕安装夹（黄色小块，模拟实物上的固定件）
clip_mat = mat
for i, y in enumerate((-1.65, -1.15, -0.65, -0.20)):
    for x in (0.035, 0.870):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.985))
        c = bpy.context.object
        c.name = f"光幕夹_{'L' if x < 0.5 else 'R'}{i}"
        c.scale = (0.018, 0.03, 0.03)
        c.data.materials.append(clip_mat)

print("=== 总对象数:", len([o for o in bpy.data.objects if o.type == 'MESH']))

# ---------------- 导出 glTF ----------------
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    export_apply=True,
    export_materials='EXPORT',
    export_yup=True,
    export_normals=True,
    export_animations=False,
)
print("=== 导出完成:", OUT_GLB)
