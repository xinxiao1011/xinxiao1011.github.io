import bpy, numpy as np
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
pts=[]
for o in bpy.data.objects:
    if o.type!='MESH' or o.parent is not None: continue
    if o.name.startswith(("补_","工件","关节_")): continue
    me=o.data; n=len(me.vertices)
    co=np.empty(n*3); me.vertices.foreach_get("co",co); co=co.reshape(n,3)
    M=np.array(o.matrix_world)
    w=(M[:3,:3]@co.T).T+M[:3,3]
    m=(w[:,2]>1.00)&(w[:,2]<1.30)
    if m.any(): pts.append(w[m])
P=np.vstack(pts)
print("### 1.0~1.3m 顶点", len(P))
key=np.round(P[:,:2]/0.05).astype(int)
uk,cnt=np.unique(key,axis=0,return_counts=True)
order=np.argsort(-cnt)
print("### 该高度有实体的 50mm 格（按顶点数）")
for i in order[:25]:
    print("   x=%.2f y=%.2f n=%d" % (uk[i][0]*0.05, uk[i][1]*0.05, cnt[i]))
