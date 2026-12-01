import bpy, sys, json, os

path = sys.argv[sys.argv.index("--") + 1]
out = sys.argv[sys.argv.index("--") + 2]
bpy.ops.wm.open_mainfile(filepath=path)

rows = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if o.name.startswith(("补_", "光幕夹_", "安全光幕")):
        continue
    me = o.data
    rows.append({
        "n": o.name,
        "v": len(me.vertices),
        "p": len(me.polygons),
        "loc": [round(c, 5) for c in o.matrix_world.translation],
        "dims": [round(c, 5) for c in o.dimensions],
        "mat": me.materials[0].name if me.materials else "",
    })

json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(f"=== {os.path.basename(path)}: {len(rows)} 个非补件网格, 顶点 {sum(r['v'] for r in rows)}, 面 {sum(r['p'] for r in rows)}")
