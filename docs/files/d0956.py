# -*- coding: utf-8 -*-
"""第 116 轮 · 从实体照片量双杆（纯 PIL，不用 numpy）"""
from PIL import Image

W = 'D:/WX/xwechat_files/wxid_wsz5zxwbmky012_be46/temp/RWTemp/2026-11/e2c8f88a9e0feef65fc551955865a6e6/'


def prof(img, y, x0, x1, label):
    px = img.convert('L').load()
    vals = [px[x, y] for x in range(x0, x1)]
    # 用字符画亮度：亮=#，中=+，暗=.
    line = ''.join('#' if v > 190 else ('+' if v > 130 else (':' if v > 80 else '.')) for v in vals)
    print(f'{label} y={y}:')
    for i in range(0, len(line), 120):
        print(f'  x{x0+i:5d} {line[i:i+120]}')


def edges(img, y, x0, x1, label):
    """打印明显跳变（|Δ|>25）的 x 位置，便于定位边界"""
    px = img.convert('L').load()
    out = []
    prev = px[x0, y]
    for x in range(x0 + 1, x1):
        v = px[x, y]
        if abs(v - prev) > 25:
            out.append((x, prev, v))
        prev = v
    print(label, 'y=', y, 'jumps:', out[:40])


top = Image.open(W + '903a4a7db3b742fb3558ee4cbd296cab.jpg')
print('top size', top.size)
# 杆段（横梁块之上、滑座之下）
for y in (300, 360, 420, 480, 540, 600):
    prof(top, y, 260, 620, 'TOP')
print()
# 横梁顶面：找左右边界
for y in (1150, 1250, 1350):
    edges(top, y, 150, 700, 'BEAM')
