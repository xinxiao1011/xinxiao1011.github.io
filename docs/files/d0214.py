import bpy
bpy.ops.wm.open_mainfile(filepath=r"D:/WorkBuddy/芯片/工作台机械臂_装配体4.blend")
for n in ('工作台_工装149','工作台_工装140','工作台_台面04','工作台_工装78','工件_绿块','工作台_工装10'):
    o=bpy.data.objects.get(n)
    if not o: print("### 缺", n); continue
    ms=[m.name for m in o.data.materials]
    info=[]
    for m in o.data.materials:
        if not m: continue
        bsdf=next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'), None) if m.use_nodes else None
        base=tuple(round(v,3) for v in (bsdf.inputs['Base Color'].default_value[:3] if bsdf else m.diffuse_color[:3]))
        info.append(f"{m.name} base={base}")
    print(f"### {n}  {len(o.data.polygons)}面  {'; '.join(info)}")
