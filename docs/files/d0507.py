# 第 112 轮：合成「装前 / 装后」对比图（左列=空位，右列=吸盘装好）
from PIL import Image, ImageDraw, ImageFont
import os

ROOT = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks'
rows = [('top', '俯视'), ('iso', '斜视'), ('front', '正前低角'), ('below', '腹下仰视'), ('wide', '中景整台')]

im0 = Image.open(os.path.join(ROOT, '_cmp112_before_top.png'))
W, H = im0.size
SC = 0.62
w, h = int(W * SC), int(H * SC)
HEAD = 92
GAP = 12
PAD = 18

canvas = Image.new('RGB', (PAD * 2 + w * 2 + GAP, HEAD + PAD + (h + GAP + 26) * len(rows)), (243, 245, 248))
d = ImageDraw.Draw(canvas)


def font(sz, bold=False):
    for p in (r'C:/Windows/Fonts/msyhbd.ttc' if bold else r'C:/Windows/Fonts/msyh.ttc',
              r'C:/Windows/Fonts/simhei.ttf'):
        try:
            return ImageFont.truetype(p, sz)
        except Exception:
            pass
    return ImageFont.load_default()


f_title = font(30, True)
f_sub = font(19)
f_tag = font(20, True)
f_small = font(17)

d.text((PAD, 18), '第 112 轮：吸盘装进末端放置台「中间空位」', fill=(22, 26, 32), font=f_title)
d.text((PAD, 56), '左列＝装前（中间空位开着）；右列＝装后（吸盘从上往下按两枚 φ6 定位销坐进坑里）', fill=(90, 98, 110), font=f_sub)

x_left = PAD
x_right = PAD + w + GAP
y = HEAD + PAD

for key, label in rows:
    for side, x in (('before', x_left), ('after', x_right)):
        p = os.path.join(ROOT, f'_cmp112_{side}_{key}.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS)
        canvas.paste(im, (x, y))
        d.rectangle([x, y, x + w - 1, y + h - 1], outline=(206, 212, 220), width=1)
        tag = ('装前 · ' if side == 'before' else '装后 · ') + label
        col = (150, 88, 60) if side == 'before' else (30, 110, 80)
        d.rectangle([x, y, x + 150, y + 26], fill=col)
        d.text((x + 8, y + 3), tag, fill=(255, 255, 255), font=f_tag)
    y += h + GAP + 26

d.text((PAD, y + 2), '吸盘：顶板 50×80 沉在 45° 锥形坑内（板顶 2.1179，台面 2.1202），Ø48 法兰露出台面 3.3 mm；'
                     '腹下 U 形抱箍 + 波纹管 + 吸嘴从中央通孔穿出，与第 108 轮实测的悬垂件同位。',
       fill=(90, 98, 110), font=f_small)

out = os.path.join(ROOT, 'cup112_before_after.png')
canvas.save(out)
print(out, canvas.size)
