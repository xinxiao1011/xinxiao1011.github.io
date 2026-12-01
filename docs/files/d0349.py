# -*- coding: utf-8 -*-
"""扫描 D:/WorkBuddy/芯片/*.STL：三角数、包围盒、是否同一装配坐标系。"""
import os, struct, glob, json

SRC = r"D:/WorkBuddy/芯片"
rows = []
for p in sorted(glob.glob(os.path.join(SRC, "*.STL"))):
    size = os.path.getsize(p)
    with open(p, "rb") as f:
        head = f.read(84)
        n = struct.unpack("<I", head[80:84])[0]
        mn = [1e18] * 3
        mx = [-1e18] * 3
        f.seek(84)
        chunk = 50 * 20000
        left = n
        while left > 0:
            take = min(left, 20000)
            buf = f.read(50 * take)
            if len(buf) < 50 * take:
                break
            for i in range(take):
                o = i * 50 + 12
                for v in range(3):
                    x, y, z = struct.unpack_from("<3f", buf, o + v * 12)
                    if x < mn[0]: mn[0] = x
                    if y < mn[1]: mn[1] = y
                    if z < mn[2]: mn[2] = z
                    if x > mx[0]: mx[0] = x
                    if y > mx[1]: mx[1] = y
                    if z > mx[2]: mx[2] = z
            left -= take
    rows.append((os.path.basename(p), size, n, mn, mx))

print("### 文件 / 大小MB / 三角数 / 包围盒 min -> max (mm)")
for name, size, n, mn, mx in rows:
    print(f"{name[:58]:60s} {size/1e6:7.2f} {n:9d}  "
          f"({mn[0]:9.1f},{mn[1]:9.1f},{mn[2]:9.1f}) -> ({mx[0]:9.1f},{mx[1]:9.1f},{mx[2]:9.1f})")

gmn = [min(r[3][i] for r in rows) for i in range(3)]
gmx = [max(r[4][i] for r in rows) for i in range(3)]
print("\n### 全局包围盒")
print("  min", [round(v, 1) for v in gmn], " max", [round(v, 1) for v in gmx],
      " size", [round(gmx[i] - gmn[i], 1) for i in range(3)])
print("### 三角面合计", sum(r[2] for r in rows))
json.dump([{"name": r[0], "size": r[1], "tris": r[2], "min": r[3], "max": r[4]} for r in rows],
          open(os.path.join(SRC, "_stl_scan.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
