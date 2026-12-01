import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_修整版.blend")
print("=== 右后角附近的水平型材 (x>0.9, y>-0.3, z 1.0~1.3)")
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith('补_'): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    if mx.x>0.9 and mx.y>-0.3 and mn.z>1.0 and mx.z<1.35:
        print("  %-14s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (o.name,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z))
print("=== 竖直立柱 (高>1.0, 截面<0.1)")
for o in bpy.data.objects:
    if o.type!='MESH' or o.name.startswith('补_'): continue
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    mn=Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws)))
    mx=Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws)))
    d=mx-mn
    if d.z>1.0 and d.x<0.10 and d.y<0.10:
        print("  %-14s x[%.3f,%.3f] y[%.3f,%.3f] z[%.3f,%.3f]" % (o.name,mn.x,mx.x,mn.y,mx.y,mn.z,mx.z))
