# -*- coding: utf-8 -*-
"""第 118 轮 · 交付拼图：盒子落点从「摄像头正下方」挪到「碰撞块方形区域」"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s118'
OUT = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks'

FONT_B = r'C:/Windows/Fonts/msyhbd.ttc'
FONT_R = r'C:/Windows/Fonts/msyh.ttc'

BG = (244, 246, 250)
CARD = (252, 253, 255)
LINE = (176, 182, 192)
INK = (32, 38, 48)
SUB = (96, 104, 118)
RED = (180, 69, 60)
GRN = (46, 125, 91)
BLU = (52, 92, 148)
AMB = (166, 122, 46)


def fb(sz):
    return ImageFont.truetype(FONT_B, sz)


def fr(sz):
    return ImageFont.truetype(FONT_R, sz)


def px(im, w):
    r = w / im.width
    return im.resize((w, int(round(im.height * r))), Image.LANCZOS)


def _fix(buf):
    if not buf.strip():
        return None
    lead = ' ' if buf[:1] == ' ' else ''
    trail = ' ' if buf[-1:] == ' ' else ''
    return lead + buf.strip() + trail


def _tokens(text):
    toks, buf = [], ''
    for ch in text:
        if ord(ch) < 128:
            buf += ch
        else:
            t = _fix(buf)
            if t:
                toks.append(t)
            buf = ''
            toks.append(ch)
    t = _fix(buf)
    if t:
        toks.append(t)
    return toks


def wrap(d, text, font, maxw):
    out, cur = [], ''
    for t in _tokens(text):
        if d.textlength(cur + t, font=font) <= maxw or not cur:
            cur += t
        else:
            out.append(cur.rstrip())
            cur = t
    if cur:
        out.append(cur.rstrip())
    return out


def grid(cells, cols, cell_w, title, subtitle, footer, out, head_h=112):
    ims = []
    for p, cap, tag, tc in cells:
        im = Image.open(p).convert('RGB')
        ims.append((px(im, cell_w), cap, tag, tc))

    rows = (len(ims) + cols - 1) // cols
    cw, ch = ims[0][0].size
    tag_h, gap, pad = 34, 26, 36

    probe = ImageDraw.Draw(Image.new('RGB', (10, 10)))
    f_cap = fr(20)
    caps = [wrap(probe, c[1], f_cap, cw - 4) for c in ims]
    nlines = max(len(c) for c in caps)
    cap_h = 10 + nlines * 30

    W = pad * 2 + cols * cw + (cols - 1) * gap
    body = rows * (tag_h + ch + cap_h) + (rows - 1) * gap
    f_foot = fr(18)
    foot = []
    for ln in footer:
        foot.extend(wrap(probe, ln, f_foot, W - pad * 2))
    fh = 26 + len(foot) * 26 + 14
    H = head_h + body + fh + pad

    canvas = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(canvas)
    d.text((pad, 26), title, font=fb(33), fill=INK)
    d.text((pad, 74), subtitle, font=fr(19), fill=SUB)
    d.line([(pad, head_h - 12), (W - pad, head_h - 12)], fill=LINE, width=1)

    for i, (im, cap, tag, tc) in enumerate(ims):
        c, r = i % cols, i // cols
        x = pad + c * (cw + gap)
        yy = head_h + r * (tag_h + ch + cap_h + gap)
        d.rectangle([x - 1, yy - 1, x + cw, yy + ch], fill=CARD, outline=LINE, width=1)
        canvas.paste(im, (x, yy))
        if tag:
            tw = d.textlength(tag, font=fb(19))
            bx, by = x + 10, yy + 10
            d.rounded_rectangle([bx, by, bx + tw + 22, by + 28], 6, fill=tc)
            d.text((bx + 11, by + 4), tag, font=fb(19), fill=(255, 255, 255))
        for k, ln in enumerate(caps[i]):
            d.text((x + 2, yy + ch + 12 + k * 30), ln, font=f_cap, fill=INK)

    fy = H - fh + 8
    d.line([(pad, fy - 10), (W - pad, fy - 10)], fill=LINE, width=1)
    for i, ln in enumerate(foot):
        d.text((pad, fy + i * 26), ln, font=f_foot, fill=SUB)

    canvas.save(os.path.join(OUT, out), quality=95)
    print('saved', out, canvas.size)


# ————————— 1. 盒子落点：摄像头正下方 → 碰撞块方形区域 —————————
grid(
    [
        (f'{CHK}/s1_before_top.png',
         '改前 · 盒心 (0.961, 0.760)：盒子整个压进摄像头底座——x 重叠 42 mm、z 重叠 110 mm，'
         '法兰 Φ158.5 边缘再压进 66×119 mm。这是流程一每次下探都穿模的根源。', '改前', RED),
        (f'{CHK}/s2_after_top.png',
         '改后 · 盒心 (0.916, 1.290)：盒子移到摄像头与碰撞块之间的空档，沿方形区域中线；'
         '与摄像头包围盒间隙 296 mm，法兰再也不会扫到立柱。', '改后', GRN),
        (f'{CHK}/s1_before_iso.png',
         '改前 · 斜视：盒子贴在立柱底座的圆弧凸台边上，右上角那根就是摄像头立柱。', '改前', RED),
        (f'{CHK}/s2_after_iso.png',
         '改后 · 斜视（同机位）：盒子已离开立柱，右侧立柱与盒子之间空出一大段带面。', '改后', GRN),
    ],
    cols=2, cell_w=660,
    title='流程一 · 盒子在传送带上的落点：从「摄像头正下方」挪到「碰撞块方形区域」',
    subtitle='四格同机位（上排正俯视、下排斜视），灰色盒子染成橙色以便对照；摄像头立柱即白色立柱件',
    footer=[
        '盒子 110 × 126.5 × 110 mm；摄像头（工作台_工装67）立柱截面 x 0.9739~1.1971 / z 0.7003~0.8196，从台面立到 3.106 m。',
        '改前盒心 z 0.760 正好在立柱 z 区间内；改后 z 1.290，盒后缘 1.345 贴住碰撞块前缘 1.3459，是这条臂够得着的最里位置（臂展 902 mm，' +
        'x = 0.916 线上 z 上限 1.366，再往里差 143 mm 够不到）。最后 223.5 mm 由传送带完成，盒子最终停在方形区域最里端 1.5135。',
    ],
    out='_s118_cmp_move.png',
)

# ————————— 2. 盒子最终进入方形区域 —————————
grid(
    [
        (f'{CHK}/w1_pocket_top.png',
         '流程九 · 盒子被传送带送进碰撞块：左右两侧梯形挡块把盒子自动归中到 x 0.916，'
         '盒前沿顶住最里端横挡内壁（z 1.5685），盒心停在 1.5135。', '入位', GRN),
        (f'{CHK}/w2_pocket_iso.png',
         '同位置斜视：盒体 110 mm 正好落在两侧挡块之间 120 mm 的槽里，左右各余 5 mm，不偏不斜。', '入位', GRN),
        (f'{CHK}/s2_after_iso.png',
         '改后 · 盒子在带面上的实际位置：右侧立柱（摄像头）与盒子之间空出一整段带面，'
         '腕部与法兰再也不会扫过立柱。', '整机', BLU),
    ],
    cols=3, cell_w=520,
    title='所有传送带动作点统一到「碰撞块最里端的方形区域」',
    subtitle='盒子 / 芯片 / 散热器三处落点全部改成 (0.916, 1.290)，流程九再沿中线把它送进 1.5135',
    footer=[
        '流程一「放入传送带 / 摄像头识别 / 再夹取」、流程二「放入芯片 / 识别 / 再吸取」、流程四「移向传送带·抓取位 / 下降对位」共 6 个姿态全部重解，',
        '残差 0.0000 mm，工具轴仍严格竖直；x 统一到方形区域中线 0.916（原 0.961 / 0.958 / 0.914 各不相同）。',
    ],
    out='_s118_cmp_pocket.png',
)
