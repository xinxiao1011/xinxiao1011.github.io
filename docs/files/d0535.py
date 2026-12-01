# -*- coding: utf-8 -*-
"""第 104 轮：吸盘固定盘 改前/改后 对比图（2 列 × 3 行）"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks'
CELL = (520, 425)
PAD = 10
BAR = 34
FONT = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 20)
FONT_S = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 15)


def cell(name):
    im = Image.open(os.path.join(ROOT, name + '.png')).convert('RGB')
    w, h = im.size
    nw = CELL[0]
    nh = int(h * nw / w)
    return im.resize((nw, nh), Image.LANCZOS)


rows = [
    [('_p104_before_top', '① 改前 · 台面上的旧固定盘（四颗 M 沉孔 + 中心方孔 + 两根定位销）'),
     ('_p104_after_top', '② 改后 · 新固定盘：同位置同高度，顶面 2.1274，中间 Φ20 通孔')],
    [('_p104_before_iso', '③ 改前 · 45°：旧盘（深灰、四颗螺丝、中心方孔）与左侧夹爪位同款'),
     ('_p104_after_iso', '④ 改后 · 45°：同轴心、同顶面，与左侧原有固定盘高低一致')],
    [('_p104_after_under', '⑤ 改后 · 仰视：吸盘安装板贴住洞底（差 0.5 mm），无悬空'),
     ('_c104f_mounted_top', '⑥ 流程二 · 吸盘被取走，固定盘留在台上（真实固定座的行为）')],
]

W = CELL[0] * 2 + PAD * 3
H = (CELL[1] + BAR + PAD) * 3 + PAD + 52
canvas = Image.new('RGB', (W, H), (247, 248, 250))
d = ImageDraw.Draw(canvas)

d.text((PAD, 14), '末端放置台 · 吸盘固定盘：旧件删除 → 新件补位（同轴心 −0.4425 / 0.871，同顶面 2.1274）',
       font=FONT, fill=(24, 28, 34))

y = 52
for row in rows:
    x = PAD
    for name, title in row:
        im = cell(name)
        canvas.paste(im, (x, y))
        d.rectangle([x, y + im.size[1], x + CELL[0], y + CELL[1] + BAR], fill=(255, 255, 255))
        d.text((x + 8, y + CELL[1] + 8), title, font=FONT_S, fill=(40, 46, 56))
        d.rectangle([x, y, x + CELL[0], y + CELL[1] + BAR], outline=(210, 214, 220))
        x += CELL[0] + PAD
    y += CELL[1] + BAR + PAD

out = os.path.join(ROOT, 'cup104_before_after.png')
canvas.save(out)
print(out, canvas.size)
