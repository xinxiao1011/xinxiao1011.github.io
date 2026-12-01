# 第 102 轮对比图：夹爪 STL 源文件 / 改前 / 改后 / 挂到法兰夹盒子
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin'
CK = os.path.join(ROOT, '_checks')
W, H = 700, 545
PAD = 14
TITLE_H = 46
BAR_H = 12

def load(n):
    im = Image.open(os.path.join(CK, n)).convert('RGB')
    s = max(W / im.width, H / im.height)
    im = im.resize((int(im.width * s + 0.5), int(im.height * s + 0.5)), Image.LANCZOS)
    x = (im.width - W) // 2
    y = (im.height - H) // 2
    return im.crop((x, y, x + W, y + H))

def font(sz):
    for p in (r'C:/Windows/Fonts/msyhbd.ttc', r'C:/Windows/Fonts/msyh.ttc', r'C:/Windows/Fonts/simhei.ttf'):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, sz)
            except Exception:
                pass
    return ImageFont.load_default()

f = font(25)
cells = [
    ('grip_iso.png', '① 夹爪.STL（用户提供，70,092 面）'),
    ('g2_ctx.png', '② 改前：模型旧件 + 程序化替身'),
    ('p102_after_ctx.png', '③ 改后：停放位＝STL 真几何'),
    ('p102_low.png', '④ 停放近景：两爪指 + 深色爪垫'),
    ('_g102_f1_a.png', '⑤ 挂上法兰夹住盒子（流程一）'),
    ('_g102_f8_b.png', '⑥ 流程八：夹紧固定台上的盒子'),
]
cols, rows = 3, 2
CW = W + PAD * 2
CH = TITLE_H + H + PAD + BAR_H
out = Image.new('RGB', (CW * cols, CH * rows), (16, 20, 26))
d = ImageDraw.Draw(out)
for i, (name, title) in enumerate(cells):
    cx = (i % cols) * CW + PAD
    cy = (i // cols) * CH + BAR_H
    im = load(name)
    out.paste(im, (cx, cy + TITLE_H))
    d.rectangle([cx - 2, cy + TITLE_H - 2, cx + W + 1, cy + TITLE_H + H + 1], outline=(70, 88, 110))
    d.text((cx + 4, cy + 8), title, fill=(226, 236, 248), font=f)
out.save(os.path.join(CK, 'grip102_before_after.png'))
print('ok', out.size)
