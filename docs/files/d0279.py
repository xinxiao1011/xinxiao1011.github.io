import bpy
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene
def tree(o):
    dg=bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(o,dg)
part=bpy.data.objects['工件_绿块']
names=['补_夹爪_指-1','补_夹爪_指1','补_夹爪_爪头-1','补_夹爪_爪头1','补_夹爪_导向块','补_夹爪_蓝色本体']
for fr in (1,52,120,140,200):
    sc.frame_set(fr); bpy.context.view_layer.update()
    tp=tree(part)
    print(f"### frame {fr}")
    for n in names:
        o=bpy.data.objects.get(n)
        if not o: continue
        ov=tp.overlap(tree(o))
        print(f"   {n:18s} 相交三角对 {len(ov)}")
