#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""STL -> GLB（按连通域拆件版）：把「下料机械手」STL 转成项目能直接加载的二进制 glTF。

为什么不在运行时用 STLLoader：
  - lib/jsm 里只带了 GLTFLoader / DRACOLoader，没有 STLLoader；
  - STL 是非索引的，31896 面 = 95688 顶点（约 2.3 MB），转 GLB 时顺手焊接顶点
    并算法线，体积减半、曲面不再一块块闪。

为什么按连通域拆：
  STL 是一整块「死面」，整件只能上一个颜色，部件树里也只有一条。
  按连通域拆成 15 个网格后，立柱 / 横梁 / 滑台 / 气爪 / 两片白色包夹指 / 螺钉
  各有名字和材质，和原来程序化那台一样能点、能查、能挂标签。

用法：python tools/stl2glb.py <输入.stl> <输出.glb>
"""
import struct, sys, json, os, math
from collections import defaultdict

# ---------------------------------------------------------------- STL 读取

def read_stl(path):
    with open(path, 'rb') as f:
        head = f.read(84)
        n = struct.unpack('<I', head[80:84])[0]
        if os.path.getsize(path) == 84 + n * 50:
            raw = f.read(n * 50)
            return [tuple(struct.unpack_from('<12fH', raw, i * 50)[3:12][k:k + 3] for k in (0, 3, 6))
                    for i in range(n)]
        f.seek(0)
        return read_ascii(f)

def read_ascii(f):
    tris, cur = [], []
    for line in f:
        s = line.strip().split()
        if len(s) == 4 and s[0].lower() == b'vertex':
            cur.append(tuple(float(x) for x in s[1:4]))
            if len(cur) == 3:
                tris.append(tuple(cur)); cur = []
    return tris

# ---------------------------------------------------------------- 焊接 / 拆件

def weld(tris, eps=1e-4):
    idx, verts, faces = {}, [], []
    q = lambda v: (round(v[0] / eps), round(v[1] / eps), round(v[2] / eps))
    for a, b, c in tris:
        f = []
        for p in (a, b, c):
            k = q(p); i = idx.get(k)
            if i is None:
                i = len(verts); idx[k] = i; verts.append(p)
            f.append(i)
        if len(set(f)) == 3:
            faces.append(tuple(f))
    return verts, faces

def components(verts, faces):
    parent = list(range(len(verts)))
    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]; x = parent[x]
        return x
    def union(a, b):
        ra, rb = find(a), find(b)
        if ra != rb: parent[ra] = rb
    for f in faces:
        union(f[0], f[1]); union(f[1], f[2])
    grp = defaultdict(list)
    for f in faces:
        grp[find(f[0])].append(f)
    return list(grp.values())

def bbox(verts, fl):
    vs = set()
    for f in fl:
        vs.update(f)
    xs = [verts[i][0] for i in vs]; ys = [verts[i][1] for i in vs]; zs = [verts[i][2] for i in vs]
    return (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs))

def normals(verts, fl):
    nrm = [[0.0, 0.0, 0.0] for _ in verts]
    for i0, i1, i2 in fl:
        p0, p1, p2 = verts[i0], verts[i1], verts[i2]
        ux, uy, uz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        vx, vy, vz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        for i in (i0, i1, i2):                    # 未归一化 = 面积加权
            nrm[i][0] += nx; nrm[i][1] += ny; nrm[i][2] += nz
    out = []
    for n in nrm:
        L = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2) or 1.0
        out.append((n[0] / L, n[1] / L, n[2] / L))
    return out

# ---------------------------------------------------------------- 识件

def classify(bb, nf):
    """按包围盒把连通域认成零件。阈值来自本件的实测（STL 毫米，模型底角在原点）。"""
    x0, x1, y0, y1, z0, z1 = bb
    w, h, d = x1 - x0, y1 - y0, z1 - z0
    if h >= 200 and w <= 80:                       # 220 高的型材立柱
        return 'col', '四槽型材立柱'
    if y0 <= 32 and h <= 32:                       # 落在原点上的柱脚
        return 'base', '柱脚底板与法兰'
    if y0 >= 140 and y1 <= 190 and w >= 40 and (z0 <= 5 or z1 >= 92):   # 末端两片夹指
        return 'pla', '白色 L 形包夹指'
    if w <= 15 and h >= 60:                        # 滑台侧面薄盖板
        return 'aluD', '滑台侧盖板'
    if h >= 100 and w <= 40 and d >= 45:           # 22.6 × 121 × 54.3 的立式滑台
        return 'slide', '立式滑台'
    if w <= 25 and h <= 45 and d >= 60:            # 横置气爪本体（轴线沿 z）
        return 'grip', '平行气爪本体'
    if y1 >= 240 and h <= 26 and w >= 100:         # 顶部横梁 / 柱顶板
        return ('cap', '柱顶安装板') if w < 130 else ('arm', '悬臂横梁')
    if h <= 12 and w >= 15:                        # 贴滑台底面的导轨座
        return 'rail', '线性导轨座'
    if nf < 400:                                   # 小件：螺钉 / 定位销
        return 'steel', '紧固螺钉'
    return 'alu', '本体'

# ---------------------------------------------------------------- GLB 写出

def write_glb(path, parts):
    """parts: [(nodeName, cnName, verts, norms, faces)]；共用一块 buffer。"""
    blob = bytearray(); views = []; accessors = []; nodes = []; meshes = []

    def add_view(data, target):
        while len(blob) % 4:
            blob.extend(b'\x00')
        off = len(blob)
        blob.extend(data)
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(data), 'target': target})
        return len(views) - 1

    for name, cn, verts, nrms, faces in parts:
        vmin = [min(v[i] for v in verts) for i in range(3)]
        vmax = [max(v[i] for v in verts) for i in range(3)]
        pos = b''.join(struct.pack('<3f', *v) for v in verts)
        nrm = b''.join(struct.pack('<3f', *v) for v in nrms)
        small = len(verts) < 65536
        idc = b''.join(struct.pack('<3H' if small else '<3I', *f) for f in faces)

        a_pos = len(accessors)
        accessors.append({'bufferView': add_view(pos, 34962), 'componentType': 5126, 'count': len(verts),
                          'type': 'VEC3', 'min': vmin, 'max': vmax})
        a_nrm = len(accessors)
        accessors.append({'bufferView': add_view(nrm, 34962), 'componentType': 5126,
                          'count': len(verts), 'type': 'VEC3'})
        a_idx = len(accessors)
        accessors.append({'bufferView': add_view(idc, 34963), 'componentType': 5123 if small else 5125,
                          'count': len(faces) * 3, 'type': 'SCALAR'})

        meshes.append({'name': name, 'primitives': [{
            'attributes': {'POSITION': a_pos, 'NORMAL': a_nrm}, 'indices': a_idx,
            'material': 0, 'mode': 4}]})
        nodes.append({'mesh': len(meshes) - 1, 'name': name, 'extras': {'cn': cn}})

    while len(blob) % 4:
        blob += b'\x00'

    gltf = {
        'asset': {'version': '2.0', 'generator': 'stl2glb.py (split)'},
        'scene': 0, 'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes, 'meshes': meshes,
        'materials': [{'name': 'raw', 'pbrMetallicRoughness': {
            'baseColorFactor': [0.78, 0.80, 0.83, 1.0], 'metallicFactor': 0.6, 'roughnessFactor': 0.45},
            'doubleSided': True}],
        'buffers': [{'byteLength': len(blob)}],
        'bufferViews': views, 'accessors': accessors,
    }
    js = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    js += b' ' * ((4 - len(js) % 4) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))

def main():
    src, dst = sys.argv[1], sys.argv[2]
    verts, faces = weld(read_stl(src))
    comps = components(verts, faces)
    parts, rows = [], []
    for fl in sorted(comps, key=len, reverse=True):
        bb = bbox(verts, fl)
        key, cn = classify(bb, len(fl))
        vs = sorted({i for f in fl for i in f})
        remap = {v: k for k, v in enumerate(vs)}
        sv = [verts[i] for i in vs]
        sf = [tuple(remap[i] for i in f) for f in fl]
        parts.append((f'unload_{key}', cn, sv, normals(sv, sf), sf))
        rows.append((key, cn, len(fl), bb))
    write_glb(dst, parts)
    print('%-8s %-18s %6s  %s' % ('key', '名称', '面数', '包围盒 x / y / z'))
    for key, cn, nf, bb in rows:
        print('%-8s %-18s %6d  %6.1f~%-6.1f %6.1f~%-6.1f %6.1f~%-6.1f' % (key, cn, nf, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5]))
    print('共 %d 件 → %s  %.0f KB' % (len(parts), dst, os.path.getsize(dst) / 1024))

if __name__ == '__main__':
    main()
