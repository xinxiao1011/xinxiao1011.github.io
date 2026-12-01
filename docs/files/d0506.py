"""第 111 轮：拼一张「装前 / 装后」对比图（2 列 × 2 行）"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = r'C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin'
C = os.path.join(ROOT, '_checks')

def load(n, w, h):
    im = Image.open(os.path.join(C, n)).convert('RGB')
    # 等比裁剪到目标比例再缩放
    tw, th = w, h
    r_src, r_dst = im.width / im.height, tw / th
    if r_src > r_dst:
        nw = int(im.height * r_dst)
        im = im.crop(((im.width - nw) // 2, 0, (im.width + nw) // 2, im.height))
    else:
        nh = int(im.width / r_dst)
        im = im.crop((0, (im.height - nh) // 2, im.width, (im.height + nh) // 2))
    return im.resize((tw, th), Image.LANCZOS)

CELL_W, CELL_H = 700, 520
GAP = 16
PAD = 18
HEAD = 56

rows = [
    [('_p111_right_top.png', '装前：最右侧空位（沉槽 + 两枚定位销）'),
     ('_g111_seat_top.png', '装后：夹爪顶板落入槽内，圆盘居中')],
    [('_g111_seat_iso.png', '装后斜视：从上往下坐实，圆盘齐台面略高 3 mm'),
     ('_g111_seat_wide.png', '装后中景：三处穴位只最右一位有夹爪')],
]

W = PAD * 2 + CELL_W * 2 + GAP
H = PAD * 2 + (CELL_H + HEAD) * 2 + GAP
canvas = Image.new('RGB', (W, H), (243, 245, 248))
d = ImageDraw.Draw(canvas)
try:
    f = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 25)
except Exception:
    f = ImageFont.load_default()

for j, row in enumerate(rows):
    for i, (fn, cap) in enumerate(row):
        x = PAD + i * (CELL_W + GAP)
        y = PAD + j * (CELL_H + HEAD + GAP)
        d.text((x + 4, y + 14), cap, fill=(24, 28, 36), font=f)
        canvas.paste(load(fn, CELL_W, CELL_H), (x, y + HEAD))

out = os.path.join(C, 'grip111_before_after.png')
canvas.save(out)
print(out, canvas.size)
