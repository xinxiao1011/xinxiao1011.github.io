# -*- coding: utf-8 -*-
"""第 120 轮 · 交付拼图：法兰 Φ52 平底盘对盘贴合吸取夹爪 / 吸盘 / 喷胶阀·安装盘"""
import os
from PIL import Image, ImageDraw, ImageFont

CHK = r'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin/_checks/_s120c'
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


# ————————— 1. 三处盘对盘贴合 —————————
grid(
    [
        (f'{CHK}/a1_grip.png',
         '夹爪 · 俯视：法兰 Φ52 平底正压在 `末端放置台_夹爪01` 盘顶，盘心 (−0.20523, 0.86743)，'
         '一整片平面盖住接触环，没有偏心。', '① 夹爪盘 2.12740', GRN),
        (f'{CHK}/b1_cup.png',
         '吸盘 · 俯视：同一口径压在 `末端放置台_吸盘01_alu` 盘顶 2.12812，'
         '盘心 (−0.44224, 0.87056)，左侧露出的黄褐色盘是喷胶阀安装盘。', '② 吸盘盘 2.12812', BLU),
        (f'{CHK}/c1_valve.png',
         '喷胶阀 · 俯视：法兰压住最左边那只黄褐色 `喷胶阀 · 安装盘`（顶面 2.29200、'
         '外径 Φ57.2、中央 Φ28 通孔），即您截图里指定的部件。', '③ 安装盘 2.29200', AMB),
        (f'{CHK}/a2_grip_low.png',
         '夹爪 · 低位侧视：两片面之间只剩 0.033 mm（0.05 mm 目标余量内的量测残差），'
         '肉眼就是贴合，无穿插。', '缝 0.033 mm', GRN),
        (f'{CHK}/b2_cup_low.png',
         '吸盘 · 低位侧视：贴合缝 0.052 mm。旧口径法兰面停在 1.876、比盘顶低 20.35 mm，'
         '等于整只法兰陷进座孔；本轮已改成盘对盘。', '缝 0.052 mm', BLU),
        (f'{CHK}/c2_valve_low.png',
         '喷胶阀 · 低位侧视：银色法兰底面正压在黄褐色环带上，贴合缝 0.053 mm，'
         '环带外径比法兰略大所以露出一圈边。', '缝 0.053 mm', AMB),
    ],
    cols=3, cell_w=560,
    title='第 120 轮 · 法兰盘一律贴住三件各自的法兰盘再吸取',
    subtitle='三列＝夹爪 / 吸盘 / 喷胶阀·安装盘；上排俯视看对位，下排低位侧视看贴合缝',
    footer=[
        '盘顶实测：夹爪 2.12740 (−0.20523, 0.86743) / 吸盘 2.12812 (−0.44224, 0.87056) / 喷胶阀·安装盘 2.29200 (−0.63471, 0.87296)。'
        'J6 原点就是法兰 Ω52 平底中心，按「盘心正上方 +0.00012 世界 = 0.05 mm」反解 IK（solve120d / solve120e / solve120f），七组点胶阀 + 三组吸盘姿态残差全部 0.000 mm。',
        '三处盘上方 220 mm、r ≤ 40 mm 的轴向净空实测全空，所以取放一律改成纯竖直下压 / 抬起，'
        '撤掉原来「降到台板前缘外 → 水平伸进板下」的绕板动作；挂接一律 attach 保留世界位姿，挂载瞬时跳变 0 mm。',
    ],
    out='_s120_cmp_mate.png',
)

# ————————— 2. 挂上 / 抬起 / 涂胶 —————————
grid(
    [
        (f'{CHK}/g0_parked.png',
         '① 停放：喷胶阀整组留在末端放置台最左位，黄褐色安装盘朝上，法兰还没过来。', '① 停放', GRN),
        (f'{CHK}/g1_touch.png',
         '② 贴盘：法兰平底正压在 `喷胶阀 · 安装盘` 顶面 2.29200，缝 0.05 mm；'
         '橙色旋钮板 / 蓝色气管那一整套阀体都在原位没动。', '② 盘对盘贴合', BLU),
        (f'{CHK}/g2_lifted.png',
         '③ 抬起：整组阀（安装盘 / 阀体 / 料筒 / 气管 / 出胶针）原样挂在法兰下离开台面，'
         '15 个子件实测全部同步抬 62.89 mm，台上原位置已空。', '③ 整阀随法兰走', AMB),
        (f'{CHK}/g3_glue.png',
         '④ 涂胶：针尖按偏心固定点反解，沿芯片四角 56 mm 方框走一圈，'
         '四角落点实测 (0.505/0.561, 2.0202, −0.150/−0.094)。', '④ 芯片涂胶', BLU),
        (f'{CHK}/d1_cup_carry.png',
         '同一套口径用在吸盘：贴住盘顶后原样 attach，整只吸盘（铝盘 + 橡胶吸嘴）'
         '跟着法兰走，放回时写回座位矩阵，反复取放零漂移。', '吸盘也照此办理', GRN),
        (f'{CHK}/f2_glue_wide.png',
         '涂胶俯视：出胶针尖停在芯片最左格上方 3 mm（y 2.0202），'
         '工具轴恒竖直，阀体不蹭机械臂腕部。', '针尖落点', AMB),
    ],
    cols=3, cell_w=560,
    title='第 120 轮 · 贴盘后原样挂上：整件随法兰走，针尖按偏心反解',
    subtitle='流程三全过程（同机位）+ 吸盘搬运对照；不再重定位模型，attach 保值姿保证零跳变',
    footer=[
        '旧口径 `g.position.set(0,0,0.14065)` + 绕 X 转 −90° 会把整阀从 y 1.8005~2.4495 吊到 1.83717~2.60154，'
        '挂上那一帧整阀下跳 254 mm；旧 vlvGrip 的 J6 停在 2.46386、比盘顶高 72.04 mm，等于根本没压到盘。'
        '本轮两者都改用 attach 保值姿，并把 7 组姿态按「J6 原点落在安装盘心 +0.05 mm」重解。',
        '针尖＝整个阀组世界 y 最低的顶点（Φ2 出胶针端点），在 J6 局部为 (−0.058020, −0.000952, 0.206055)，'
        '含 58 mm 横向偏心 —— 涂胶四角按 `valveTip()` 反解而不是按 J6 原点，这是本轮最容易算错的一步。',
        '覆盖范围：流程一（夹爪）、流程二 / 五 / 七（吸盘共 3 组取放）、流程三（喷胶阀），6 处取放序列统一改成'
        '「上方 63 mm → 悬停 12.6 mm → 贴盘 0.05 mm」三点，边界 i 值不变；十条流程连跑 14737 帧、0 NaN、0 报错，三件归位误差 0 mm。',
    ],
    out='_s120_cmp_carry.png',
)
