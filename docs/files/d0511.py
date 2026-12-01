# -*- coding: utf-8 -*-
"""第 121 轮 · 交付拼图：流程六夹爪从「悬空」改为「向内收缩夹住散热器」"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s121'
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


# 改后（grip=1 夹住）vs 改前（grip=0.172 悬空）
grid(
    [
        (f'{CHK}/c_grip_heat.png',
         '改后 · 斜视：两个白色爪指从两侧向内收缩，左爪齿面清晰贴住散热器侧壁，'
         '无缝隙；右爪同样咬入（被翅片挡住，数据见下方）。', '改后 · 夹住（grip=1）', GRN),
        (f'{CHK}/c_grip_heat_low.png',
         '改后 · 低位：爪指包住散热器上段，爪垫压在翅片端面实体上（翅片沿 z 连续，'
         '不是插进翅片间隙），贴合关系稳定。', '改后 · 低位', GRN),
        (f'{CHK}/c_grip_heat_front.png',
         '改后 · 正面：夹爪对称地夹在散热器两侧，件被两片爪指稳稳抱住。', '改后 · 正面', BLU),
    ],
    cols=3, cell_w=560,
    title='第 121 轮 · 流程六夹爪向内收缩夹住散热器',
    subtitle='同机位对比：左=改后（grip 1，爪指内距 84.53 mm），右=改前（grip 0.172，爪指内距 104.89 mm 悬空）',
    footer=[
        '根因：流程六夹散热器用的 GRIP_HEAT=0.172 是「替身夹爪（FLOW_TOOL）内距 = 105−24·grip」时期的旧口径；'
        '第 115 轮夹爪换成真件（gripSeated）后开合口径变了，0.172 映射成 gap 53.93 mm → 爪指内距 104.89 mm，'
        '比散热器宽 88.28 mm 还大 16.6 mm，两爪张开在件两侧悬空。',
        '修法：GRIP_HEAT 改为 1，与流程四夹散热器（一直 grip:1，回归无穿模）完全统一。实测爪指内距 84.53 mm、'
        '件宽 88.28 mm、咬入 3.74 mm（单边 1.87 mm），「件在爪指之间」= true，爪指与件 y 重叠 30.91 mm。',
        '验收：十条流程连跑 14737 帧、0 NaN、0 pageerror、三件归位误差 0；流程六穿模审计最小间隙 0 mm'
        '仅来自夹爪盘贴法兰/工装04 底座等既有设计贴合，爪指夹散热器各段无新穿模。',
    ],
    out='_s121_cmp_grip.png',
)
