# -*- coding: utf-8 -*-
"""第 116 轮 · 交付对比拼图（矩形伸长块→双圆柱伸缩杆、待机缩回/工作伸出、流程胶片）"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s116'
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


# ————————— 1. 矩形伸长块 → 两根圆柱伸缩杆 —————————
grid(
    [
        (f'{CHK}/a_now_iso.png', '改前 · 横梁末端是一整块 118.8 × 32 × 56 mm 的矩形「加长段」，末端面是平的方板', '改前', RED),
        (f'{CHK}/d_after_iso.png', '改后 · 同一机位同一伸出量：矩形块消失，换成两根 Φ8 光亮圆柱杆 + 杆端螺母 + 导杆板', '改后', GRN),
        (f'{CHK}/a_now_side.png', '改前 · 侧视：从横梁端面到滑台侧盖板是一段实心方料，看不出任何杆件', '改前', RED),
        (f'{CHK}/d_after_side.png', '改后 · 侧视：两根杆平行穿过导杆板，杆头锁进滑台侧盖板', '改后', GRN),
    ],
    cols=2, cell_w=660,
    title='下料机械手 · 悬臂横梁伸长杆：矩形伸长块 → 两根圆柱伸缩杆',
    subtitle='机位、机位参数、伸出量（118.8 mm）与光照完全一致，只换了这一处几何',
    footer=[
        '尺寸全部由俯视照片 + STL 端面反推：杆径 Φ8、两杆中心距 24 mm（z = ±12）、杆长 160 mm、杆轴 y = 251 mm；杆端 x = 82 mm 正好顶在滑台侧盖板内面（实测 82.01）。',
        '杆只能走在 y ≤ 255 的下带：柱顶安装板一直铺到 x = 82.6、占住 y 256.5~276.5，走上带会从板正面钻出来（射线实测，见交接日志通道表）。',
    ],
    out='_s116_cmp_rod.png',
)

# ————————— 2. 待机缩回 / 工作伸出 —————————
grid(
    [
        (f'{CHK}/e_iso_idle.png', '常驻待机 · 杆全缩：横梁端面直接贴住滑台侧盖板，两杆完全收在梁内，外面一根都看不到', '待机', BLU),
        (f'{CHK}/e_iso_ext.png', '流程动作 · 杆伸出 118.8 mm：两根杆平行托着滑台一起推出去', '工作', GRN),
        (f'{CHK}/e_iso_idle_top.png', '待机 · 俯视：两杆沿横梁轴线收进梁体，梁头与滑台之间没有任何杆件露出', '待机', BLU),
        (f'{CHK}/e_iso_ext_top.png', '工作 · 俯视：两根杆左右并排、中心距 24 mm，与实体俯视图两根杆的排布一致', '工作', GRN),
        (f'{CHK}/e_scn_idle.png', '整机中待机：机械手不工作时就停在这个姿态，长杆不伸出、不占用任何空间', '待机', BLU),
        (f'{CHK}/e_scn_ext.png', '整机中工作：只有流程下达取放指令、执行到伸杆段时才会伸出来', '工作', GRN),
    ],
    cols=2, cell_w=660,
    title='待机闲置不伸杆 · 只在流程动作时伸出',
    subtitle='常驻 ext = 0（全缩）；流程八伸杆段 0 → 118.8，段 3~10 保持，段 11 后半缩回 0，复位再归 0',
    footer=[
        '实测常驻态：{"ext":0, "cyl":-50, "jaw":0, "yaw":180}；流程跑完复位后仍是 {"ext":0, "cyl":-50, "jaw":0, "yaw":180}，精确回到待机。',
        '杆长 160 mm 两头都不外露：伸到头杆尾落在 40.8 mm（梁端 65.3），缩到底杆尾 −78 mm（梁尾 −89.3），所以任何一种姿态都看不到杆屁股。',
    ],
    out='_s116_cmp_state.png',
)

# ————————— 3. 伸杆 / 缩杆时序 —————————
flow = [
    ('k0_idle', '待机 · ext 0 mm：流程未启动，杆全缩，梁头贴住滑台'),
    ('k1_extend_mid', '伸杆中 · ext 46.9 mm：段 2 后 60%，杆从导杆板里出一半'),
    ('k2_extend_full', '伸到位 · ext 118.8 mm：段 2 末伸到底，之后段 3~10 一直保持'),
    ('k7_retract_mid', '缩杆中 · ext 51.8 mm：段 11 后段，与气缸抬升同时进行'),
    ('k8_retracted', '复位 · ext 0 mm：流程结束，杆全缩、贴回滑台'),
]
grid(
    [(f'{CHK}/{n}.png', c, f'{i+1:02d}', BLU) for i, (n, c) in enumerate(flow)],
    cols=5, cell_w=370,
    title='流程八 · 伸杆 / 缩杆时序（同一机位 5 帧，帧上 ext 为实测值）',
    subtitle='杆只在段 2 伸出、段 11 缩回；其余待机、上料、复位各状态下 ext 恒为 0',
    footer=[
        '逐段扫描实测：段 2 → 6.2 / 44.4 / 104.3 / 118.8；段 3~10 恒 118.8；段 11 → 100.1 / 54.6 / 4.6 / 0。',
        '时序设计：伸杆放在段 2 末（盒子刚被碰撞块挡住、机械手仍朝 180°），杆背向盒子伸出去不会刮到料；段 3 转 90° 时杆已到位，',
        '之后所有取放位置与第 91 轮完全一致，不必重算；段 11 后半缩回与气缸上升同时，那时盒子已被带面送走。',
    ],
    out='_s116_cmp_flow.png',
)
