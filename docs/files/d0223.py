import bpy
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:\WorkBuddy\芯片\工作台机械臂实验动作_动画版.blend")
sc = bpy.context.scene

def bbox(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return (Vector((min(v.x for v in ws), min(v.y for v in ws), min(v.z for v in ws))),
            Vector((max(v.x for v in ws), max(v.y for v in ws), max(v.z for v in ws))))

targets = [o for o in bpy.data.objects
           if o.type == 'MESH' and (o.name.startswith(("补_加热台", "补_HMI")))]
print("=== 目标件", len(targets))
tb = [(o.name, bbox(o)) for o in targets]

arm = set()
for g in ('RIG_J1', 'RIG_J2', 'RIG_J3', 'RIG_J4', 'RIG_J5', 'RIG_J6'):
    e = bpy.data.objects.get(g)
    if e:
        for ch in e.children:
            arm.add(ch.name)
arm = [bpy.data.objects[n] for n in arm if bpy.data.objects[n].type == 'MESH']

worst = {}
for f in range(1, 241, 4):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    for n, (tmn, tmx) in tb:
        for o in arm:
            mn, mx = bbox(o)
            ov = [min(mx[i], tmx[i]) - max(mn[i], tmn[i]) for i in range(3)]
            if all(v > 0.003 for v in ov):
                d = min(ov)
                if d > worst.get(n, (0, None))[0]:
                    worst[n] = (d, f"{o.name}@f{f}")
for n, (d, who) in worst.items():
    print(f"  冲突 {n} 最深 {d*1000:.0f}mm -> {who}")
print("=== 冲突件数", len(worst))
