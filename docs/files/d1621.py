# -*- coding: utf-8 -*-
"""第 115 轮 · 交付对比拼图（改动前/后穿台板、爪指三档行程、夹盒前后、流程胶片）"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks'
OUT = CHK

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
    """ASCII 连续段（数字、单位、空格、符号）整段不可拆；中文逐字可拆"""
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
    """按像素宽度折行，数字与单位不拆开"""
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
    """cells: [(path, caption, tag, tagcolor)]"""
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
    fh = 26 + len(footer) * 26 + 14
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
    for i, ln in enumerate(footer):
        d.text((pad, fy + i * 26), ln, font=fr(18), fill=SUB)

    canvas.save(os.path.join(OUT, out), quality=95)
    print('saved', out, canvas.size)


# ————————————————— 1. 穿台板：改前 / 改后 —————————————————
grid(
    [
        (f'{CHK}/_s115_ab_before_75.png', '改前 · 抬升 75 mm：爪指按自然内距 60.8 mm 张开，外侧那只正好压在台板实体上', '改前', RED),
        (f'{CHK}/_s115_ab_after_75.png', '改后 · 抬升 75 mm：爪指收拢到 11.6 mm，两只一起落进台面 74×36 mm 贯穿孔', '改后', GRN),
        (f'{CHK}/_s115_ab_before_100.png', '改前 · 抬升 100 mm：60.8 mm 张开的爪指被台板前缘整段吞掉（必然穿板）', '改前', RED),
        (f'{CHK}/_s115_ab_after_100.png', '改后 · 抬升 100 mm：全程留在孔口投影内，与台板零相交', '改后', GRN),
    ],
    cols=2, cell_w=660,
    title='末端放置台 · 夹爪取放穿模：改前 / 改后',
    subtitle='同一机位（侧视 dir=[1,0.20,0.10]、距 0.44、跨 0.115）在台板厚度带内逐级抬升对比',
    footer=[
        '实测：改前抬升 70~95 mm 段，爪指剜入台板 323~642 个顶点、最深 17 mm；改后 0/10/…/140 mm 逐档审计全部为 0。',
        '收拢量不是写死的：由孔口几何反算 dTuck，实测收到内距 11.6 mm 时两指恰好落在 74×36 mm 孔口投影内。',
    ],
    out='_s115_cmp_pass.png',
)

# ————————————————— 2. 爪指三档行程 —————————————————
# 先裁掉大片留白，让爪指在格子里放大（局部 2.2×）
for _n in ('tuck', 'grip', 'open'):
    _im = Image.open(f'{CHK}/_s115_stroke_{_n}.png').convert('RGB')
    _im.crop((283, 175, 617, 762)).save(f'{CHK}/_s115_strokec_{_n}.png')

grid(
    [
        (f'{CHK}/_s115_strokec_tuck.png', '内距 11.6 mm — 收拢（放进 / 取出末端放置台时）', '收拢', BLU),
        (f'{CHK}/_s115_strokec_grip.png', '内距 45.4 mm — 夹持（夹住 46.1 mm 盒子，单边压 0.3 mm）', '夹持', AMB),
        (f'{CHK}/_s115_strokec_open.png', '内距 66.0 mm — 张开（套盒前，单边余 10 mm）', '张开', GRN),
    ],
    cols=3, cell_w=480,
    title='夹爪爪指 · 真实内外伸缩（同一机位的三档内距）',
    subtitle='本体 + GRIP_JAW_N + GRIP_JAW_P 三块独立几何，爪指沿本体局部 ±z 平移，行程 54.4 mm',
    footer=[
        '原模型是 STL 直出单体网格（verts 66942 / tris 70092 / 270 个连通块），按 index 三连并查集拆出可动爪指；三块共用顶点属性、只各带 index，显存零增长。',
        '流程八夹持量由 −0.34 改为 +1.00 —— 原值只产生 1.7 mm 微动，这就是「爪子没夹到盒子」的直接原因。',
    ],
    out='_s115_cmp_stroke.png',
)

# ————————————————— 3. 夹盒前后 —————————————————
grid(
    [
        (f'{CHK}/_s115_zoom_before.png', '改前 · 爪口 60.8 mm（自然内距，爪子从不往里收）：盒宽 46.1 mm，两侧各空 7.4 mm，爪垫碰不到盒子', '改前', RED),
        (f'{CHK}/_s115_zoom_after.png', '改后 · 爪口 45.4 mm：两片爪垫同时压上盒面（单边压制 0.35 mm），夹持成立', '改后', GRN),
    ],
    cols=2, cell_w=620,
    title='夹取工件 · 爪垫真实接触盒面（局部 3× 放大）',
    subtitle='同一帧、同一机位，只改爪口内距；盒子实测 46.0 × 53.0 × 46.1 mm',
    footer=[
        '改前流程八的夹持量是 −0.34，只能让爪口从 60.8 mm 动到 59.1 mm（1.7 mm 微动），所以截图里两只爪子始终悬在盒子两侧。',
        '改为 +1.00 后爪口走到 45.4 mm，比盒宽小 0.7 mm，两片爪垫各压 0.35 mm —— 既贴紧又不穿透。',
    ],
    out='_s115_cmp_grip.png',
)

# ————————————————— 4. 流程一胶片 —————————————————
flow = [
    ('_s115_f_dock', '对接：法兰落到夹爪顶盘'),
    ('_s115_f_pass1', '取件 1/3：爪指收拢过孔'),
    ('_s115_f_pass2', '取件 2/3：穿出台板厚度带'),
    ('_s115_f_pass3', '取件 3/3：完全脱出'),
    ('_s115_f_out', '抬出：爪指保持收拢'),
    ('_s115_f_open', '张开：66.0 mm 套盒'),
    ('_s115_f_grip', '夹紧：45.4 mm 夹住盒子'),
    ('_s115_f_carry', '搬运：夹持状态随臂走'),
]
grid(
    [(f'{CHK}/{n}.png', c, f'{i+1:02d}', BLU) for i, (n, c) in enumerate(flow)],
    cols=4, cell_w=440,
    title='流程一 · 取夹爪 → 夹盒 → 搬运（8 个关键时刻）',
    subtitle='流程运行中 40 帧逐帧测爪指穿插：0/40 帧、maxBad=0、maxPen=0 mm',
    footer=[
        '几何保护 #jawInTable()：指尖尚未完全拔出末端放置台（落在台板 XY 内且 j6.y < 台面 +140 mm）时强制把爪口收到 11.6 mm，',
        '即使流程时序被打断也不会穿模；拔出后才按 toolGrip 正常开合。',
    ],
    out='_s115_cmp_flow.png',
)
