import json, sys
from PIL import Image, ImageDraw
S = 0.002386016545956327
TOP = 2.1202

def draw(fn, out, axis, u0, u1, ymm0, ymm1, px=20, title=''):
    d = json.load(open(fn))
    V = 1
    U = 0 if axis == 'z' else 2
    v0 = TOP + ymm0 * S; v1 = TOP + ymm1 * S
    W = int((u1 - u0) / S * px); H = int((v1 - v0) / S * px)
    im = Image.new('RGB', (W + 1, H + 1), (255, 255, 255)); dr = ImageDraw.Draw(im)
    def mx(u): return (u - u0) / S * px
    def my(v): return H - (v - v0) / S * px
    # 10mm 网格 + 1mm 细网格
    for k in range(0, int((u1 - u0) / S) + 1):
        u = u0 + k * S
        dr.line([(mx(u), 0), (mx(u), H)], fill=(225, 225, 225) if k % 10 else (200, 200, 200))
    for k in range(0, int(ymm1 - ymm0) + 1):
        v = v0 + k * S
        dr.line([(0, my(v)), (W, my(v))], fill=(225, 225, 225) if k % 10 else (200, 200, 200))
    for s in d['segs']:
        a, b = s
        dr.line([(mx(a[U]), my(a[V])), (mx(b[U]), my(b[V]))], fill=(0, 0, 0), width=2)
    dr.line([(0, my(TOP)), (W, my(TOP))], fill=(255, 0, 0), width=2)
    im.save(out)
    print(out, im.size, 'u', round(u0, 4), round(u1, 4), 'y mm', ymm0, ymm1)

cfg = json.loads(sys.argv[1])
draw(cfg['fn'], cfg['out'], cfg['axis'], cfg['u0'], cfg['u1'], cfg['y0'], cfg['y1'], cfg.get('px', 20))
