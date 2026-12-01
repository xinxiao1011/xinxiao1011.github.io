import bpy
from mathutils import Vector
SRC = r"D:/WorkBuddy/芯片/工作台机械臂实验动作_动画版.blend"
OUT = r"C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/"
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
for m in bpy.data.materials:
    if m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                c = n.inputs["Base Color"].default_value
                m.diffuse_color = (c[0], c[1], c[2], 1.0); break
for o in list(bpy.data.objects):
    if o.type in {'LIGHT','CAMERA','FONT'}:
        bpy.data.objects.remove(o, do_unlink=True)

def bb(o):
    ws=[o.matrix_world @ Vector(c) for c in o.bound_box]
    return (Vector((min(v.x for v in ws),min(v.y for v in ws),min(v.z for v in ws))),
            Vector((max(v.x for v in ws),max(v.y for v in ws),max(v.z for v in ws))))

# 只给大件打标签
KEY = [o for o in bpy.data.objects if o.type=='MESH']
labels=[]
for o in KEY:
    mn,mx = bb(o); d = mx-mn
    area = d.x*d.y
    if o.name.startswith("补_"):
        base = "_".join(o.name.split("_")[:3])
    elif d.z > 0.02 and (area > 0.012 or d.z > 0.10):
        base = o.name
    else:
        continue
    labels.append((base, (mn+mx)/2, max(d.x,d.y)))

# 合并同名（同一装置的多个零件）
merged={}
for base,c,s in labels:
    if base in merged:
        c0,s0 = merged[base]
        merged[base]=((c0+c)/2, max(s0,s))
    else:
        merged[base]=(c,s)

mat = bpy.data.materials.new("LBL"); mat.use_nodes=True
b = next(n for n in mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
b.inputs['Base Color'].default_value=(0,0,0,1)
b.inputs['Emission Color'].default_value=(0,0,0,1)
mat.diffuse_color=(0,0,0,1)

for base,(c,s) in merged.items():
    cu = bpy.data.curves.new(name="T", type='FONT')
    cu.body = base.replace("补_","")
    cu.size = min(0.030, max(0.016, s*0.32))
    cu.align_x='CENTER'; cu.align_y='CENTER'
    ob = bpy.data.objects.new("T_"+base, cu)
    ob.location = (c.x, c.y, 2.30)
    ob.rotation_euler = (0,0,0)
    sc.collection.objects.link(ob)
    ob.data.materials.append(mat)
print("=== labels", len(merged))
for k,v in sorted(merged.items()):
    print("  %-22s (%.3f, %.3f) size %.3f" % (k, v[0].x, v[0].y, v[1]))

cd=bpy.data.cameras.new("C"); cam=bpy.data.objects.new("C",cd)
sc.collection.objects.link(cam); sc.camera=cam
sc.render.engine='BLENDER_WORKBENCH'
sh=sc.display.shading; sh.light='STUDIO'; sh.color_type='MATERIAL'
sh.show_shadows=True; sh.show_cavity=True; sh.cavity_type='BOTH'
sc.render.image_settings.file_format='PNG'
def shot(name,pos,tgt,res,ortho):
    cd.type='ORTHO'; cd.ortho_scale=ortho
    cam.location=Vector(pos)
    cam.rotation_euler=(Vector(tgt)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    sc.render.resolution_x,sc.render.resolution_y=res
    sc.render.filepath=OUT+name+".png"; bpy.ops.render.render(write_still=True); print("=== ",name)
shot("lb_top",(0.575,-1.00,3.2),(0.575,-1.00,0.9),(1800,2000),1.40)
