import bpy, re
from collections import defaultdict
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend")
g = defaultdict(int)
for o in bpy.data.objects:
    if o.type!='MESH': continue
    n=o.name
    if n.startswith('补_'):
        k = n[2:].split('_')[0]
        g['补_'+k]+=1
    elif n.startswith('RIG') or n.startswith('工件') or n.startswith('关节'):
        g[n]+=1
    else:
        g['GZTJXB']+=1
for k,v in sorted(g.items(), key=lambda t:-t[1]):
    print("%-14s %d" % (k,v))
print("=== 补_ 开头的全部（前60）")
names=[o.name for o in bpy.data.objects if o.name.startswith('补_')]
for n in names[:60]: print("  ",n)
