import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/models/bench_anim_draco.glb")
from mathutils import Vector
cnt = {}
for o in bpy.data.objects:
    k = o.name.split('_')[0] if o.name.startswith(('补_','RIG_','工件')) else 'OTHER'
    cnt[k] = cnt.get(k,0)+1
print("### 对象分类", cnt, "总", len(bpy.data.objects))
for o in bpy.data.objects:
    if o.name.startswith(('补_夹爪','补_三色灯','工件')) and o.type=='MESH':
        print("###", o.name, "parent=", o.parent.name if o.parent else None, "verts", len(o.data.vertices))
