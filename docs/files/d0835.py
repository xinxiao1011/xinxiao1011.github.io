# -*- coding: utf-8 -*-
"""第 103 轮：三色灯增高前后对比图（2 列 × 3 行）"""
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks'
CELL = (500, 425)
PAD = 10
BAR = 34
FONT = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 20)
FONT_S = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 16)


def cell(name):
    im = Image.open(os.path.join(ROOT, name + '.png')).convert('RGB')
    return im.resize(CELL, Image.LANCZOS)


rows = [
    [('_l103_before_full', '① 改前 · 整站（灯 vs 台架）'), ('_l103_after_full', '② 改后 · 整站（578 mm）')],
    [('_l103_before_side', '③ 改前 · 灯特写：灯头直接坐在台面上'), ('_l103_after_side', '④ 改后 · 灯特写：标准 400 mm 立柱')],
    [('_l103_flow2_gap', '⑤ 流程二最近帧 · 腕部掠过灯头，间隙 132 mm'), ('_l103_flow2_gap2', '⑥ 同一帧换角度 · 无接触、无穿模')],
]

W = CELL[0] * 2 + PAD * 3
H = (CELL[1] + BAR + PAD) * 3 + PAD + 52
canvas = Image.new('RGB', (W, H), (247, 248, 250))
d = ImageDraw.Draw(canvas)

d.text((PAD, 14), '三色灯增高：第 50 轮压到 310 mm → 本轮恢复标准 578 mm（立柱 152 → 420 mm）',
       font=FONT, fill=(24, 28, 34))

y = 52
for row in rows:
    x = PAD
    for name, title in row:
        im = cell(name)
        canvas.paste(im, (x, y))
        d.rectangle([x, y + CELL[1], x + CELL[0], y + CELL[1] + BAR], fill=(255, 255, 255))
        d.text((x + 8, y + CELL[1] + 8), title, font=FONT_S, fill=(40, 46, 56))
        d.rectangle([x, y, x + CELL[0], y + CELL[1] + BAR], outline=(210, 214, 220))
        x += CELL[0] + PAD
    y += CELL[1] + BAR + PAD

out = os.path.join(ROOT, 'lamp103_before_after.png')
canvas.save(out)
print(out, canvas.size)
