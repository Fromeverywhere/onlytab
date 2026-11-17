# -*- coding: utf-8 -*-
"""生成 OnlyTab 广告图：1:1 / 4:3 / 16:9 / 6:1（临时脚本，生成后删除）"""
import os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont

S = 2                     # 超采样倍数
FD = 'C:/Windows/Fonts/'
OUT = 'public/ad'
os.makedirs(OUT, exist_ok=True)

BG = [(10, 21, 38), (16, 42, 76), (13, 59, 82)]
INK = (234, 242, 255)
DIM = (160, 182, 210)
CY = (34, 211, 238)
BL = (59, 130, 246)
PU = (139, 92, 246)
ACC = [(125, 211, 252), (34, 211, 238), (167, 139, 250)]
LOGO = [(139, 92, 246), (59, 130, 246), (34, 211, 238)]


def grad_array(w, h, colors, angle=135.0):
    w = max(int(w), 1); h = max(int(h), 1)
    if colors and isinstance(colors[0], (int, float)):
        colors = [colors, colors]
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    rad = math.radians(angle)
    t = (xs / max(w - 1, 1)) * math.cos(rad) + (ys / max(h - 1, 1)) * math.sin(rad)
    t = (t - t.min()) / (t.max() - t.min() + 1e-6)
    stops = [np.array(c, np.float32) for c in colors]
    pos = np.linspace(0, 1, len(stops))
    out = np.zeros((h, w, 3), np.float32)
    for i in range(len(stops) - 1):
        m = (t >= pos[i]) & (t <= pos[i + 1])
        f = np.zeros_like(t)
        f[m] = (t[m] - pos[i]) / (pos[i + 1] - pos[i] + 1e-6)
        for k in range(3):
            out[..., k] = np.where(m, stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f, out[..., k])
    return out.astype(np.uint8)


def font(name, size):
    return ImageFont.truetype(FD + name, max(int(size * S), 6))


def rrect_mask(w, h, r):
    m = Image.new('L', (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], radius=int(r), fill=255)
    return m


def fill_rrect(ov, box, r, colors=None, solid=None, angle=135, stroke=None, sw=1):
    x0, y0, x1, y1 = [int(round(v * S)) for v in box]
    w, h = max(x1 - x0, 1), max(y1 - y0, 1)
    al = 255
    if solid is not None and len(solid) == 4:
        al, solid = solid[3], solid[:3]
    if colors is not None:
        if isinstance(colors[0], (int, float)):
            if len(colors) == 4:
                al, colors = colors[3], [colors[:3], colors[:3]]
        elif len(colors[0]) == 4:
            al, colors = colors[0][3], [c[:3] for c in colors]
    m = rrect_mask(w, h, r * S)
    if al < 255:
        m = m.point(lambda v: int(v * al / 255.0))
    if solid is not None:
        gi = Image.new('RGB', (w, h), solid[:3])
    else:
        gi = Image.fromarray(grad_array(w, h, colors, angle)).convert('RGB')
    ov.alpha_composite(Image.merge('RGBA', gi.split() + (m,)), (x0, y0))
    if stroke is not None:
        ImageDraw.Draw(ov).rounded_rectangle([x0, y0, x0 + w - 1, y0 + h - 1],
                                             radius=int(r * S), outline=stroke, width=max(int(sw * S), 1))


def txt(ov, xy, s, f, fill=INK, anchor='la', spacing=1.0):
    ImageDraw.Draw(ov).multiline_text((xy[0] * S, xy[1] * S), s, font=f,
                                      fill=fill if len(fill) == 4 else fill + (255,),
                                      anchor=anchor, spacing=int(spacing * f.size))


def gtxt(ov, xy, s, f, colors, anchor='la', angle=118):
    tmp = Image.new('L', ov.size, 0)
    ImageDraw.Draw(tmp).text((xy[0] * S, xy[1] * S), s, font=f, fill=255, anchor=anchor)
    bb = tmp.getbbox()
    if not bb:
        return
    g = Image.fromarray(grad_array(bb[2] - bb[0], bb[3] - bb[1], colors, angle)).convert('RGB')
    ov.paste(g, (bb[0], bb[1]), tmp.crop(bb))


def tw(f, s):
    return ImageDraw.Draw(Image.new('L', (8, 8))).textlength(s, font=f) / S


def make_bg(W, H):
    lw, lh = max(W // 5, 2), max(H // 5, 2)
    img = Image.fromarray(grad_array(lw, lh, BG, 160)).resize((W, H), Image.BICUBIC)
    arr = np.asarray(img).astype(np.float32)
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    for fx, fy, rx, ry, c, al in [
        (0.82, -0.06, 0.66 * W, 0.62 * H, BL, 0.48),
        (0.04, 0.04, 0.50 * W, 0.48 * H, CY, 0.22),
        (0.50, 1.18, 0.62 * W, 0.55 * H, (99, 102, 241), 0.30),
    ]:
        m = (np.exp(-(((xs - fx * W) / rx) ** 2 + ((ys - fy * H) / ry) ** 2) * 1.85) * al)[..., None]
        arr = arr * (1 - m) + np.array(c, np.float32) * m
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')

    # 点阵
    W2, H2 = W * S, H * S
    dots = Image.new('RGBA', (W2, H2), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots)
    step, rad = 34 * S, 1.5 * S
    for y in range(int(step * 0.6), H2, step):
        for x in range(int(step * 0.6), W2, step):
            dd.ellipse([x - rad, y - rad, x + rad, y + rad], fill=(255, 255, 255, 52))
    ys2, xs2 = np.mgrid[0:H2, 0:W2].astype(np.float32)
    dm = np.exp(-(((xs2 / W2 - 0.5) / 0.62) ** 2 + ((ys2 / H2 - 0.30) / 0.72) ** 2) * 2.0)
    a = np.asarray(dots).copy()
    a[..., 3] = (a[..., 3].astype(np.float32) * dm).astype(np.uint8)
    dots = Image.fromarray(a, 'RGBA').resize((W, H), Image.LANCZOS)
    img = Image.alpha_composite(img, dots)

    # 暗角
    vg = np.clip(1.0 - 0.55 * (((xs / W - 0.5) ** 2 * 1.2 + (ys / H - 0.5) ** 2) ** 1.15), 0, 1)[..., None]
    arr = np.asarray(img.convert('RGB')).astype(np.float32) * vg
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert('RGBA')


def mark(ov, x, y, size):
    """logo：圆角渐变方块 + 白色窗口图形"""
    fill_rrect(ov, (x, y, x + size, y + size), size * 0.265, LOGO, angle=135)
    u = size / 64.0
    d = ImageDraw.Draw(ov)
    X, Y = x * S, y * S
    w = max(int(2.6 * u * S), 1)
    d.rounded_rectangle([X + 14.5 * u * S, Y + 16.5 * u * S, X + 49.5 * u * S, Y + 47.5 * u * S],
                        radius=int(9 * u * S), outline=(255, 255, 255, 245), width=w)
    d.line([X + 15 * u * S, Y + 26.5 * u * S, X + 49 * u * S, Y + 26.5 * u * S],
           fill=(255, 255, 255, 245), width=w)
    for cx in (21, 27):
        r = 1.9 * u * S
        d.ellipse([X + cx * u * S - r, Y + 21.5 * u * S - r, X + cx * u * S + r, Y + 21.5 * u * S + r],
                  fill=(255, 255, 255, 245))
    d.line([X + 22.5 * u * S, Y + 33.5 * u * S, X + 41.5 * u * S, Y + 33.5 * u * S],
           fill=(255, 255, 255, 235), width=max(int(2.4 * u * S), 1))
    d.line([X + 22.5 * u * S, Y + 39.5 * u * S, X + 34.5 * u * S, Y + 39.5 * u * S],
           fill=(255, 255, 255, 195), width=max(int(2.4 * u * S), 1))


def pill(ov, cx, cy, text, fs=15, padx=16, h=32, color=CY, alpha=0.13):
    f = font('msyh.ttc', fs)
    w = tw(f, text) + padx * 2 + 14
    x = cx - w / 2
    fill_rrect(ov, (x, cy - h / 2, x + w, cy + h / 2), h / 2, (14, 60, 78),
               stroke=color + (95,), sw=1.1)
    d = ImageDraw.Draw(ov)
    r = 3.2
    d.ellipse([(x + padx) * S - r * S, cy * S - r * S, (x + padx) * S + r * S, cy * S + r * S],
              fill=color + (255,))
    txt(ov, (x + padx + 12, cy), text, f, color + (255,), anchor='lm')
    return w


GLYPHS = ['grid', 'bars', 'play', 'home', 'cloud', 'link', 'term', 'folder', 'search', 'dots', 'bell', 'mail']


def glyph(d, cx, cy, s, kind):
    lw = max(int(s * 0.115), 1)
    if kind == 'grid':
        off, rad = s * 0.155, s * 0.105
        for dx in (-off, off):
            for dy in (-off, off):
                d.rounded_rectangle([cx + dx - rad, cy + dy - rad, cx + dx + rad, cy + dy + rad],
                                    radius=int(rad * 0.5), fill=(255, 255, 255, 240))
    elif kind == 'bars':
        for i, hh in enumerate((.34, .58, .78, .46)):
            x = cx + (i - 1.5) * s * .19
            d.rounded_rectangle([x - s * .05, cy + s * (.39 - hh), x + s * .05, cy + s * .39],
                                radius=int(s * .05), fill=(255, 255, 255, 235))
    elif kind == 'play':
        d.polygon([(cx - s * .17, cy - s * .26), (cx + s * .27, cy), (cx - s * .17, cy + s * .26)],
                  fill=(255, 255, 255, 235))
    elif kind == 'home':
        d.line([(cx - s * .3, cy + s * .02), (cx, cy - s * .28), (cx + s * .3, cy + s * .02)],
               fill=(255, 255, 255, 235), width=lw, joint='curve')
        d.line([(cx - s * .21, cy - s * .02), (cx - s * .21, cy + s * .3),
                (cx + s * .21, cy + s * .3), (cx + s * .21, cy - s * .02)],
               fill=(255, 255, 255, 235), width=lw, joint='curve')
    elif kind == 'cloud':
        for ccx, ccy, r in ((-0.14, -0.08, 0.165), (0.08, -0.15, 0.185)):
            d.ellipse([cx + (ccx - r) * s, cy + (ccy - r) * s, cx + (ccx + r) * s, cy + (ccy + r) * s],
                      fill=(255, 255, 255, 235))
        d.rounded_rectangle([cx - s * .30, cy - s * .02, cx + s * .29, cy + s * .21],
                            radius=int(s * .115), fill=(255, 255, 255, 235))
    elif kind == 'link':
        d.arc([cx - s * .34, cy - s * .16, cx + s * .04, cy + s * .22], 40, 300, fill=(255, 255, 255, 230), width=lw)
        d.arc([cx - s * .04, cy - s * .22, cx + s * .34, cy + s * .16], 220, 480, fill=(255, 255, 255, 230), width=lw)
    elif kind == 'term':
        d.line([(cx - s * .26, cy - s * .16), (cx - s * .04, cy), (cx - s * .26, cy + s * .16)],
               fill=(255, 255, 255, 235), width=lw, joint='curve')
        d.line([(cx + s * .04, cy + s * .18), (cx + s * .28, cy + s * .18)], fill=(255, 255, 255, 235), width=lw)
    elif kind == 'folder':
        d.rounded_rectangle([cx - s * .30, cy - s * .20, cx + s * .30, cy + s * .24],
                            radius=int(s * .07), outline=(255, 255, 255, 230), width=lw)
        d.line([(cx - s * .30, cy - s * .04), (cx + s * .30, cy - s * .04)], fill=(255, 255, 255, 190), width=max(lw // 2, 1))
    elif kind == 'search':
        d.ellipse([cx - s * .26, cy - s * .26, cx + s * .12, cy + s * .12], outline=(255, 255, 255, 230), width=lw)
        d.line([(cx + s * .14, cy + s * .14), (cx + s * .28, cy + s * .28)], fill=(255, 255, 255, 230), width=lw)
    elif kind == 'dots':
        for i in range(3):
            yy = cy + (i - 1) * s * .21
            for j in range(3):
                xx = cx + (j - 1) * s * .21
                d.ellipse([xx - s * .05, yy - s * .05, xx + s * .05, yy + s * .05], fill=(255, 255, 255, 225))
    elif kind == 'bell':
        d.arc([cx - s * .24, cy - s * .26, cx + s * .24, cy + s * .22], 180, 360, fill=(255, 255, 255, 235), width=lw)
        d.line([(cx - s * .24, cy - s * .02), (cx - s * .24, cy + s * .18)], fill=(255, 255, 255, 235), width=lw)
        d.line([(cx + s * .24, cy - s * .02), (cx + s * .24, cy + s * .18)], fill=(255, 255, 255, 235), width=lw)
        d.line([(cx - s * .30, cy + s * .18), (cx + s * .30, cy + s * .18)], fill=(255, 255, 255, 235), width=lw)
        d.ellipse([cx - s * .06, cy + s * .23, cx + s * .06, cy + s * .34], fill=(255, 255, 255, 235))
    elif kind == 'mail':
        d.rounded_rectangle([cx - s * .30, cy - s * .20, cx + s * .30, cy + s * .20],
                            radius=int(s * .06), outline=(255, 255, 255, 230), width=lw)
        d.line([(cx - s * .28, cy - s * .16), (cx, cy + s * .04), (cx + s * .28, cy - s * .16)],
               fill=(255, 255, 255, 230), width=lw, joint='curve')


def tile(ov, x, y, size, kind, hue=0, alpha=255):
    tint = [(99, 102, 241), (34, 211, 238), (59, 130, 246), (139, 92, 246),
            (16, 185, 129), (244, 114, 182)][hue % 6]
    fill_rrect(ov, (x, y, x + size, y + size), size * 0.245,
               [(48, 70, 104, int(235 * alpha / 255)), (tint[0], tint[1], tint[2], int(150 * alpha / 255))],
               angle=140, stroke=(255, 255, 255, int(34 * alpha / 255)), sw=1.1)
    d = ImageDraw.Draw(ov)
    glyph(d, (x + size / 2) * S, (y + size / 2) * S, size * S * 0.84, kind)


def footer(ov, W, H, y, fs=16, col=(150, 172, 200)):
    f = font('msyh.ttc', fs)
    txt(ov, (W / 2, y), '纯 Node · 零依赖 · 47 MB 镜像 · 一条 docker 命令自建',
        f, col + (255,), anchor='ma')
    txt(ov, (W / 2, y + fs * 1.9), 'github.com/Fromeverywhere/onlytab', font('msyh.ttc', fs - 1),
        (110, 132, 162, 255), anchor='ma')


# ---------------- 1:1 ----------------
def p_square(W=1080, H=1080):
    img = make_bg(W, H)
    ov = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    fbrand = font('msyhbd.ttc', 40)
    ms, gapb = 74, 20
    total = ms + gapb + tw(fbrand, 'OnlyTab')
    bx = W / 2 - total / 2
    mark(ov, bx, 80, ms)
    txt(ov, (bx + ms + gapb, 80 + ms / 2), 'OnlyTab', fbrand, INK + (255,), anchor='lm')
    pill(ov, W / 2, 224, 'v0.9 · 全新版本', 14, 18, 30)

    gtxt(ov, (W / 2, 300), '一个页面', font('msyhbd.ttc', 92), ACC, anchor='ma')
    gtxt(ov, (W / 2, 410), '装下你所有入口', font('msyhbd.ttc', 92), ACC, anchor='ma')

    txt(ov, (W / 2, 556), '分页面 · 图标分组 · 小组件混排 · 访客公开页',
        font('msyh.ttc', 31), (206, 220, 240, 255), anchor='ma')
    txt(ov, (W / 2, 606), '一条命令，自建你的浏览器导航首页',
        font('msyh.ttc', 27), (150, 174, 204, 255), anchor='ma')

    n, sz, gap = 6, 96, 26
    x0 = W / 2 - (n * sz + (n - 1) * gap) / 2
    for i in range(n):
        tile(ov, x0 + i * (sz + gap), 706, sz, GLYPHS[i], i)

    footer(ov, W, H, 900)
    img.alpha_composite(ov.resize((W, H), Image.LANCZOS))
    return img


# ---------------- 4:3 ----------------
def p_43(W=1200, H=900):
    img = make_bg(W, H)
    ov = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    mark(ov, 84, 72, 62)
    txt(ov, (160, 86), 'OnlyTab', font('msyhbd.ttc', 34), INK + (255,))

    x = 84
    pill_left = font('msyh.ttc', 14)
    label = 'v0.9 · 纯 Node 零依赖'
    wlab = tw(pill_left, label) + 44
    fill_rrect(ov, (x, 200, x + wlab, 236), 18, (14, 60, 78), stroke=CY + (95,), sw=1.1)
    d = ImageDraw.Draw(ov)
    d.ellipse([(x + 16) * S - 4 * S, 218 * S - 4 * S, (x + 16) * S + 4 * S, 218 * S + 4 * S], fill=CY + (255,))
    txt(ov, (x + 30, 218), label, pill_left, CY + (255,), anchor='lm')

    gtxt(ov, (x, 268), '一个页面', font('msyhbd.ttc', 72), ACC, anchor='la')
    gtxt(ov, (x, 352), '装下所有入口', font('msyhbd.ttc', 72), ACC, anchor='la')
    txt(ov, (x, 462), '分页面 · 图标分组 · 小组件混排',
        font('msyh.ttc', 24), (198, 214, 236, 255))
    txt(ov, (x, 502), '多用户与访客公开页', font('msyh.ttc', 24), (198, 214, 236, 255))
    txt(ov, (x, 576), '纯 Node · 零依赖 · 47 MB 镜像', font('msyh.ttc', 19), (140, 164, 194, 255))
    txt(ov, (x, 608), 'github.com/Fromeverywhere/onlytab', font('msyh.ttc', 18), (112, 134, 164, 255))

    for i, (v, lab) in enumerate([('0', '运行时依赖'), ('47 MB', 'Docker 镜像'), ('1 个', '配置文件')]):
        sx = x + i * 154
        txt(ov, (sx, 686), v, font('msyhbd.ttc', 30), (236, 244, 255, 255))
        txt(ov, (sx, 730), lab, font('msyh.ttc', 15), (138, 160, 190, 255))

    # 右侧卡片
    cx, cy, cw, ch = 616, 168, 500, 566
    fill_rrect(ov, (cx, cy, cx + cw, cy + ch), 26, (16, 30, 50), stroke=(255, 255, 255, 26), sw=1.2)
    d = ImageDraw.Draw(ov)
    for i, c in enumerate([(255, 107, 107), (255, 199, 89), (76, 217, 123)]):
        d.ellipse([(cx + 24 + i * 20) * S, (cy + 26) * S, (cx + 24 + i * 20) * S + 10 * S, (cy + 36) * S],
                  fill=c + (215,))
    fill_rrect(ov, (cx + 96, cy + 20, cx + cw - 24, cy + 44), 12, (255, 255, 255, 16))
    txt(ov, (cx + 112, cy + 32), 'onlytab.local', font('msyh.ttc', 13), (150, 172, 200, 255), anchor='lm')

    # 5 列 × 3 行图标（严格落在卡片内）
    gsz, ggap = 70, 15
    gw = 5 * gsz + 4 * ggap
    gx, gy = cx + (cw - gw) / 2, cy + 74
    for r in range(3):
        for c in range(5):
            idx = r * 5 + c
            tile(ov, gx + c * (gsz + ggap), gy + r * (gsz + ggap + 12), gsz, GLYPHS[idx % 12], idx)

    # 分组两张卡
    yb = cy + 366
    gw2 = (cw - 60 - 12) / 2
    for gi, title in enumerate(['NAS', 'AI 工具']):
        bx = cx + 30 + gi * (gw2 + 12)
        fill_rrect(ov, (bx, yb, bx + gw2, yb + 126), 18, (255, 255, 255, 15),
                   stroke=(255, 255, 255, 28), sw=1.1)
        txt(ov, (bx + 18, yb + 14), title, font('msyhbd.ttc', 15), (222, 232, 248, 255))
        for k in range(3):
            tile(ov, bx + 18 + k * 58, yb + 50, 46, GLYPHS[(k + gi * 4 + 4) % 12], k + gi + 2)

    fill_rrect(ov, (cx + 30, yb + 146, cx + cw - 30, yb + 186), 14, (255, 255, 255, 12))
    txt(ov, (cx + 30 + 20, yb + 166), '拖动图标即可重排 · 拖到别处自动建组',
        font('msyh.ttc', 14), (146, 168, 198, 255), anchor='lm')

    img.alpha_composite(ov.resize((W, H), Image.LANCZOS))
    return img


# ---------------- 16:9 ----------------
def p_169(W=1920, H=1080):
    img = make_bg(W, H)
    ov = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    mark(ov, 110, 92, 68)
    txt(ov, (194, 108), 'OnlyTab', font('msyhbd.ttc', 38), INK + (255,))

    x = 110
    f14 = font('msyh.ttc', 15)
    label = 'v0.9 · 纯 Node 零依赖 · 47 MB'
    wlab = tw(f14, label) + 48
    fill_rrect(ov, (x, 244, x + wlab, 284), 20, (14, 60, 78), stroke=CY + (95,), sw=1.2)
    d = ImageDraw.Draw(ov)
    d.ellipse([(x + 18) * S - 4 * S, 264 * S - 4 * S, (x + 18) * S + 4 * S, 264 * S + 4 * S], fill=CY + (255,))
    txt(ov, (x + 32, 264), label, f14, CY + (255,), anchor='lm')

    gtxt(ov, (x, 320), '一个页面', font('msyhbd.ttc', 96), ACC, anchor='la')
    gtxt(ov, (x, 432), '装下所有入口', font('msyhbd.ttc', 96), ACC, anchor='la')
    txt(ov, (x, 580), '分页面  ·  图标分组  ·  小组件混排  ·  访客公开页',
        font('msyh.ttc', 28), (204, 218, 238, 255))
    txt(ov, (x, 632), '一条 docker 命令，自建你的浏览器导航首页',
        font('msyh.ttc', 24), (144, 168, 198, 255))

    # 主按钮
    fb = font('msyhbd.ttc', 19)
    bw = tw(fb, '立即体验') + 52
    fill_rrect(ov, (x, 700, x + bw, 756), 14, [BL, CY], angle=135)
    txt(ov, (x + bw / 2, 728), '立即体验', fb, (4, 18, 31, 255), anchor='mm')
    fill_rrect(ov, (x + bw + 16, 700, x + bw + 16 + tw(fb, '查看部署') + 44, 756), 14,
               (255, 255, 255, 18), stroke=(255, 255, 255, 40), sw=1.2)
    txt(ov, (x + bw + 16 + (tw(fb, '查看部署') + 44) / 2, 728), '查看部署', fb, INK + (255,), anchor='mm')

    txt(ov, (x, 812), 'github.com/Fromeverywhere/onlytab', font('msyh.ttc', 17), (108, 130, 160, 255))

    fchip = font('msyh.ttc', 15)
    cxp = x
    for c in ['分页面图标', '拖拽建组', '访客公开页', 'Excel 导入导出']:
        cwid = tw(fchip, c) + 40
        fill_rrect(ov, (cxp, 862, cxp + cwid, 902), 20, (255, 255, 255, 16),
                   stroke=(255, 255, 255, 38), sw=1.2)
        txt(ov, (cxp + cwid / 2, 882), c, fchip, (176, 196, 222, 255), anchor='mm')
        cxp += cwid + 12

    # 右侧窗口
    cx, cy, cw, ch = 1010, 150, 800, 780
    fill_rrect(ov, (cx, cy, cx + cw, cy + ch), 30, (17, 32, 53), stroke=(255, 255, 255, 28), sw=1.3)
    d = ImageDraw.Draw(ov)
    for i, c in enumerate([(255, 107, 107), (255, 199, 89), (76, 217, 123)]):
        d.ellipse([(cx + 28 + i * 22) * S, (cy + 28) * S, (cx + 28 + i * 22) * S + 11 * S, (cy + 39) * S],
                  fill=c + (220,))
    fill_rrect(ov, (cx + 120, cy + 21, cx + cw - 28, cy + 47), 13, (255, 255, 255, 18))
    d = ImageDraw.Draw(ov)
    glyph(d, (cx + 142) * S, (cy + 34) * S, 22 * S, 'search')
    txt(ov, (cx + 160, cy + 34), '搜索 / 快捷入口…', font('msyh.ttc', 13), (146, 168, 198, 255), anchor='lm')

    gx, gy, gsz, ggap = cx + 44, cy + 78, 88, 24
    for r in range(2):
        for c in range(6):
            tile(ov, gx + c * (gsz + ggap), gy + r * (gsz + ggap + 18), gsz, GLYPHS[(r * 6 + c) % 12], r * 6 + c)

    # 小组件条（天气 / 日历 / 图片）
    wy = cy + 322
    for i, (t1, t2) in enumerate([('杭州 · 多云', '18°  体感 17°'), ('11 月 17 日', '星期一 · 农历九月廿八'),
                                  ('图片卡片', '自定义背景图')]):
        wx = cx + 44 + i * 244
        fill_rrect(ov, (wx, wy, wx + 220, wy + 104), 18, (255, 255, 255, 15),
                   stroke=(255, 255, 255, 30), sw=1.1)
        txt(ov, (wx + 20, wy + 18), t1, font('msyhbd.ttc', 15), (226, 236, 250, 255))
        txt(ov, (wx + 20, wy + 46), t2, font('msyh.ttc', 12.5), (150, 172, 202, 255))
        txt(ov, (wx + 110, wy + 88), ['天气', '日历', '图片'][i], font('msyh.ttc', 12),
            (128, 150, 180, 255), anchor='md')

    # 两个分组卡片
    yb = cy + 460
    for gi, (title, n) in enumerate([('NAS 服务', 5), ('AI 工具', 5)]):
        bx = cx + 30 + gi * (cw / 2 - 6)
        bw2 = cw / 2 - 34
        fill_rrect(ov, (bx, yb, bx + bw2, yb + 150), 20, (255, 255, 255, 16))
        txt(ov, (bx + 22, yb + 18), title, font('msyhbd.ttc', 16), (224, 234, 250, 255))
        txt(ov, (bx + bw2 - 22, yb + 18), str(n), font('msyh.ttc', 14), (140, 164, 196, 255), anchor='ra')
        for k in range(5):
            tile(ov, bx + 22 + k * 56, yb + 56, 46, GLYPHS[(k + gi * 3) % 12], k + gi)

    fill_rrect(ov, (cx + 30, cy + ch - 96, cx + cw - 30, cy + ch - 34), 16, (255, 255, 255, 10))
    txt(ov, (cx + 52, cy + ch - 65), '拖动任意位置即可重排 · 拖到图标上自动建组',
        font('msyh.ttc', 15), (150, 172, 202, 255), anchor='lm')

    img.alpha_composite(ov.resize((W, H), Image.LANCZOS))
    return img


# ---------------- 6:1 ----------------
def p_61(W=1800, H=300):
    img = make_bg(W, H)
    ov = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    mark(ov, 72, H / 2 - 30, 60)
    txt(ov, (148, H / 2 - 14), 'OnlyTab', font('msyhbd.ttc', 36), INK + (255,), anchor='lm')
    txt(ov, (148, H / 2 + 20), '浏览器导航首页', font('msyh.ttc', 16), (140, 164, 196, 255), anchor='lm')

    d = ImageDraw.Draw(ov)
    d.line([400 * S, 76 * S, 400 * S, (H - 76) * S], fill=(255, 255, 255, 40), width=int(1.2 * S))

    f1, f2 = font('msyh.ttc', 17), font('msyh.ttc', 15)
    l1, l2 = '纯 Node · 零依赖 · 47 MB 镜像', 'github.com/Fromeverywhere/onlytab'
    text_left = W - 72 - max(tw(f1, l1), tw(f2, l2))
    tsz, tgap, tn = 52, 12, 3
    tw_all = tn * tsz + (tn - 1) * tgap
    tiles_left = text_left - 46 - tw_all
    tag_c = (400 + tiles_left) / 2

    gtxt(ov, (tag_c, H / 2), '一个页面，装下你所有入口', font('msyhbd.ttc', 46), ACC, anchor='mm')

    for i in range(tn):
        tile(ov, tiles_left + i * (tsz + tgap), H / 2 - tsz / 2, tsz, GLYPHS[i + 2], i + 1)

    txt(ov, (W - 72, H / 2 - 14), l1, f1, (168, 190, 216, 255), anchor='rm')
    txt(ov, (W - 72, H / 2 + 20), l2, f2, (112, 134, 164, 255), anchor='rm')

    img.alpha_composite(ov.resize((W, H), Image.LANCZOS))
    return img


for name, fn in [('16x9.png', p_169), ('1x1.png', p_square), ('4x3.png', p_43), ('6x1.png', p_61)]:
    im = fn()
    im.convert('RGB').save(os.path.join(OUT, name), optimize=True)
    print(name, im.size, round(os.path.getsize(os.path.join(OUT, name)) / 1024), 'KB')
