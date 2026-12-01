import bpy, bmesh

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_修整版.blend")

mat = bpy.data.materials.new("安全光幕_黄")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (1.0, 0.72, 0.02, 1)
bsdf.inputs["Roughness"].default_value = 0.35
if "Emission Color" in bsdf.inputs:
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.70, 0.05, 1)
    bsdf.inputs["Emission Strength"].default_value = 0.35
mat.blend_method = 'BLEND'

def panel(name, x, y0, y1, z0, z1, thick=0.004):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= thick; v.co.y *= (y1 - y0); v.co.z *= (z1 - z0)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.location = (x, (y0 + y1) / 2, (z0 + z1) / 2)
    me.materials.append(mat)

panel("安全光幕_左", 0.035, -1.72, -0.13, 0.985, 1.145)
panel("安全光幕_右", 0.870, -1.72, -0.13, 0.985, 1.145)

for i, y in enumerate((-1.65, -1.15, -0.65, -0.20)):
    for x in (0.035, 0.870):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, 0.985))
        c = bpy.context.object
        c.name = f"光幕夹_{'L' if x < 0.5 else 'R'}{i}"
        c.scale = (0.018, 0.03, 0.03)
        c.data.materials.append(mat)

bpy.ops.wm.save_mainfile()
print("=== 已保存含光幕的修整版 blend")
