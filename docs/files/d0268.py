# -*- coding: utf-8 -*-
"""机械臂（含夹爪）逐帧 vs 全部静态件 的包围盒互穿检测。"""
import bpy, numpy as np
from mathutils import Vector

bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
sc = bpy.context.scene


def wbb(o):
    ws = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return (np.array([min(v[i] for v in ws) for i in range(3)]),
            np.array([max(v[i] for v in ws) for i in range(3)]))


arm, stat = [], []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    p = o.parent
    if p is not None and p.name.startswith("RIG_"):
        arm.append(o)
    elif o.name.startswith("补_"):
        stat.append(o)          # 三色灯等
    else:
        stat.append(o)
print("### 机械臂件", len(arm), " 静态件", len(stat))

worst = {}
for f in range(1, 241, 3):
    sc.frame_set(f)
    bpy.context.view_layer.update()
    sb = [(o.name, *wbb(o)) for o in stat]
    for a in arm:
        amn, amx = wbb(a)
        for n, smn, smx in sb:
            ov = np.minimum(amx, smx) - np.maximum(amn, smn)
            if (ov > 0.002).all():
                d = float(ov.min())
                if d > worst.get(n, (0, ""))[0]:
                    worst[n] = (d, f"{a.name}@f{f}")
for n, (d, who) in sorted(worst.items(), key=lambda kv: -kv[1][0])[:15]:
    print(f"### {n:16s} 最深 {d*1000:5.0f}mm  {who}")
print("### 冲突件数", len(worst))
