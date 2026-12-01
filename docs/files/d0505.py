# 第 107 轮：吸盘位「封板 → 坑」对比图（含夹爪位参照）
from PIL import Image, ImageDraw, ImageFont
import os
ROOT = r'C:\Users\MECHREVO\WorkBuddy\2026-11-16-16-57-46\digital-twin\_checks'
cols = [
    ('吸盘位 · 俯视', '_t107a_cup_top.png', '_t107c_cup_top.png'),
    ('吸盘位 · 斜视', '_t107a_cup_iso.png', '_t107c_cup_iso.png'),
    ('吸盘位 · 前视', '_t107a_cup_front.png', '_t107c_cup_front.png'),
    ('夹爪位 · 斜视（参照）', '_t107c_grip_iso.png', '_t107c_grip_iso.png'),
]
W, H = 470, 385
pad, top = 10, 54
canvas = Image.new('RGB', (len(cols) * (W + pad) + pad, 2 * (H + 30) + top + 20), (22, 26, 34))
d = ImageDraw.Draw(canvas)
try:
    f = ImageFont.truetype('C:/Windows/Fonts/msyh.ttc', 17)
    fb = ImageFont.truetype('C:/Windows/Fonts/msyhbd.ttc', 22)
except Exception:
    f = fb = ImageFont.load_default()
d.text((12, 12), '第 107 轮：末端放置台吸盘位 —— 第 106 轮的封板已撤，坑保留（与夹爪位同一套 −2 / −12 台阶）', font=fb, fill=(235, 240, 248))
for c, (title, before, after) in enumerate(cols):
    x = pad + c * (W + pad)
    d.text((x, top - 22), title, font=f, fill=(160, 200, 255))
    for r, (fn, tag) in enumerate([(before, '改前（封平）'), (after, '改后（坑）')]):
        y = top + r * (H + 30)
        p = os.path.join(ROOT, fn)
        if os.path.exists(p):
            im = Image.open(p).convert('RGB').resize((W, H), Image.LANCZOS)
            canvas.paste(im, (x, y))
        d.rectangle([x, y, x + W - 1, y + H - 1], outline=(60, 70, 86))
        d.text((x + 6, y + H + 4), tag, font=f, fill=(220, 226, 236) if r else (250, 180, 160))
out = os.path.join(ROOT, 'cup_pit107_before_after.png')
canvas.save(out)
print(out, canvas.size)
