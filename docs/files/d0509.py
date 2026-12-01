# -*- coding: utf-8 -*-
"""第 119 轮 · 交付拼图：盒子落点回到「摄像头下方」，轨迹沿带面中线直行到方形区域最里端"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s119'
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


# ————————— 1. 落点：从「方形区域前」回到「摄像头下方」 —————————
grid(
    [
        (f'{CHK}/h1_old_top.png',
         '上一轮的位置 · 盒心 (0.916, 1.290)：盒子停在碰撞块前缘，离摄像头立柱还有 530 mm，'
         '看着「安全」，但并不是您截图里「摄像头下方」的那个位置。', '上一轮（偏了）', RED),
        (f'{CHK}/h2_new_top.png',
         '本轮位置 · 盒心 (0.916, 0.760)：盒子整块落在摄像头（青色件）在带面上的投影范围以内，'
         '即「摄像头正下方」；同时 x 压在带面中线 0.9145 / 槽中线 0.9149 上，进槽左右各余 5.1 mm 对称。', '本轮（对）', GRN),
        (f'{CHK}/m1_iso.png',
         '本轮位置 · 斜视：橙盒坐在两块梯形挡块中间的槽面上，画面下方那组青色件正是摄像头立柱与夹紧横臂，'
         '盒子与它同处 x 0.69~1.24 的这条带面带上。', '斜视', BLU),
        (f'{CHK}/k4_track.png',
         '轨迹终点 · 流程九把盒子从 0.760 沿中线一路送出 753.5 mm，停在碰撞块最里端方形区域中央，'
         '左右对称、顶住横挡内壁。', '终点', AMB),
    ],
    cols=2, cell_w=640,
    title='流程一 · 盒子落点回到「摄像头下方」，轨迹沿带面中线直行',
    subtitle='上排正俯视同机位对照（灰盒染橙、摄像头染青、其余件隐去）；下排斜视与轨迹终点',
    footer=[
        '摄像头（工作台_工装67）在带面上的投影：x 0.687~1.235、z 0.581~0.939；本轮盒体 x 0.861~0.971、z 0.697~0.823 —— 整个盒子都在投影范围内，'
        '这才是「放在摄像头下方」。上一轮 z 1.290 已跑出投影 350 mm，属于改错了位置。',
        'x 之所以定 0.916（与上一轮的 0.961 不同）：碰撞块槽内宽 0.856~0.976，只有 x = 0.916 能让 110 mm 宽的盒子左右余量各 5.1 mm；'
        'x 0.961 时右半 40 mm 会压在槽壁上。带面中线 0.9145、槽中线 0.9149，三者一致。',
    ],
    out='_s119_cmp_drop.png',
)

# ————————— 2. 五处落点复验 —————————
grid(
    [
        (f'{CHK}/k0_track.png', '流程九起点 z 0.760（＝流程一放盒处），盒子先在摄像头下方，再起步。', 'z 0.760', GRN),
        (f'{CHK}/k1_track.png', 'z 0.950：盒心刚越过摄像头投影边界 0.939（超出 11 mm），从这一格起盒子开始离开「正下方」。', 'z 0.950', BLU),
        (f'{CHK}/k2_track.png', 'z 1.140：越过碰撞块前缘 1.3459 之前，盒子还带着 205 mm 余量。', 'z 1.140', BLU),
        (f'{CHK}/k3_track.png', 'z 1.330：盒前沿 1.393 进入两侧梯形挡块之间，开始被自动归中。', 'z 1.330', AMB),
        (f'{CHK}/k4_track.png', 'z 1.5135：盒前沿 1.5765 顶住横挡内壁 1.5685（贴合 8 mm 容差），停在方形区域最里端。', 'z 1.5135', AMB),
        (f'{CHK}/m2_iso.png', '终点斜视：盒子已进到两块梯形挡块之间，盒体 110 mm 落在 120 mm 的槽里，左右各余 5 mm。', '终点', BLU),
    ],
    cols=3, cell_w=520,
    title='流程九 · 盒子沿带面中线直行 753.5 mm，落进碰撞块最里端方形区域',
    subtitle='六格按 z 顺序排列（0.760 → 1.5135），全部 x = 0.916、不做任何横向让位',
    footer=[
        '轨迹是纯 +z 直线（S9.from (0.916, 0.760) → S9.to (0.916, 1.5135)），本轮撤掉了上一轮为绕摄像头加的 via 途经点：'
        '落点回到 0.760 之后，再绕 z 1.00 反而会让盒子先冲过去再退回来。',
        '段时长从 1.2 s 放宽到 3.2 s（平均 235 mm/s），与传送带线速匹配，盒子不会打滑。',
    ],
    out='_s119_cmp_track.png',
)
