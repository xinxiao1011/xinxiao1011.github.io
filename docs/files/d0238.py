import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_STL版.blend")
print("### 夹爪件")
for o in bpy.data.objects:
    if o.type!='MESH' or not o.name.startswith("补_夹爪"): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
    print(f"  {o.name:22s} x{mn[0]:.3f}~{mx[0]:.3f} y{mn[1]:.3f}~{mx[1]:.3f} z{mn[2]:.3f}~{mx[2]:.3f}  parent={o.parent.name if o.parent else None}")
print("### J6 枢轴世界位置")
p=bpy.data.objects.get('RIG_J6'); print("  ", [round(v,4) for v in p.matrix_world.translation])
print("### 台面块 BLK002 采样：z 分布")
o=bpy.data.objects.get('BLK002')
import collections
c=collections.Counter()
for v in o.data.vertices:
    w=o.matrix_world @ v.co
    c[round(w.z,3)]+=1
for z,n in sorted(c.items())[:8]: print(f"   z={z} n={n}")
