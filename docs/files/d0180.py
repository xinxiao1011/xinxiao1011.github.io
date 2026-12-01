import bpy
import sys

blend_path = r"D:\WorkBuddy\芯片\工作台机械臂实验动作.blend"
out_path = r"C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\models\chip_scene.glb"

bpy.ops.wm.open_mainfile(filepath=blend_path)

# 报告场景信息
print("=== SCENE INFO ===")
print("Objects:", len(bpy.data.objects))
for obj in bpy.data.objects:
    print("  OBJ:", obj.name, obj.type)
print("Materials:", len(bpy.data.materials))
for m in bpy.data.materials:
    print("  MAT:", m.name)
print("Animations/Actions:", [a.name for a in bpy.data.actions])

# 清理未使用的顶点组等
bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

# 导出 glb（保留材质/贴图/动画）
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format='GLB',
    export_animations=True,
    export_apply=False,
    export_skins=True,
    export_materials='EXPORT',
    export_image_format='AUTO',
    export_yup=True,
)
print("=== EXPORT DONE ===")
