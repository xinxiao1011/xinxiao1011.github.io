# -*- coding: utf-8 -*-
import bpy
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc=bpy.context.scene; sc.frame_set(1); bpy.context.view_layer.update()

def chain(o):
    out=[]
    p=o
    while p:
        out.append(p.name)
        p=p.parent
    return out

rigs=[n for n in ('RIG_J1','RIG_J2','RIG_J3','RIG_J4','RIG_J5','RIG_J6')]
print("### RIG 存在性")
for n in rigs:
    o=bpy.data.objects.get(n)
    print(f"  {n}: {'YES' if o else 'NO'}  父={o.parent.name if o and o.parent else '-'}")

print("### 每个 RIG 直属网格数")
for n in rigs:
    o=bpy.data.objects.get(n)
    if not o: continue
    direct=[c.name for c in o.children if c.type=='MESH']
    print(f"  {n}: 直属网格 {len(direct)}  子节点 {[c.name for c in o.children][:8]}")

print("### 机械臂网格 -> 所属 RIG")
def owner(o):
    p=o.parent
    while p:
        if p.name.startswith('RIG_'): return p.name
        p=p.parent
    return 'NONE'
from collections import defaultdict
d=defaultdict(list)
for o in bpy.data.objects:
    if o.type!='MESH': continue
    if not (o.name.startswith('机械臂_') or o.name.startswith('补_夹爪') or o.name.startswith('关节_')):
        continue
    d[owner(o)].append(o)

for k in sorted(d):
    lst=d[k]
    print(f"--- {k}: {len(lst)} 件")
    for o in lst[:6]:
        ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
        mn=[min(v[i] for v in ws) for i in range(3)]; mx=[max(v[i] for v in ws) for i in range(3)]
        print(f"      {o.name:20s} x{mn[0]:+.3f}~{mx[0]:+.3f} y{mn[1]:+.3f}~{mx[1]:+.3f} z{mn[2]:+.3f}~{mx[2]:+.3f}")
