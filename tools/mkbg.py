# -*- coding: utf-8 -*-
"""OnlyTab v0.10 预设背景图生成脚本（Pillow + numpy，仅开发期使用，不进镜像）

生成 7 张 1920x1080 壁纸到 public/bg/（v0.11 增加两张日间浅色）：
  aurora  极光        dusk   暮色山峦     sakura 樱粉云雾
  ink     水墨青灰    nebula 深空星云
  dawn    晨雾（日间浅色）          linen  亚麻（日间暖米色）
全部是「模糊色块 + 噪点 + 暗角」，体积小（< 400KB）、适合做毛玻璃底图。
用法：python tools/mkbg.py
"""
import os
import math
import numpy as np
from PIL import Image, ImageFilter

W, H = 1920, 1080
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'bg')


def base(w, h, top, bottom, angle=115.0):
    """线性渐变底（左上 -> 右下）"""
    n = np.zeros((h, w, 3), dtype=np.float32)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    a = math.radians(angle)
    t = (xx / max(w - 1, 1)) * math.cos(a) + (yy / max(h - 1, 1)) * math.sin(a)
    t = (t - t.min()) / max(t.max() - t.min(), 1e-6)
    for i in range(3):
        n[..., i] = top[i] + (bottom[i] - top[i]) * t
    return n


def blob(n, cx, cy, r, color, strength=1.0, squash=1.0):
    """在画布上叠一个柔和径向色斑（cx/cy/r 都是相对比例）"""
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (xx - cx * w) / (r * w)
    dy = (yy - cy * h) / (r * w * squash)
    d = np.sqrt(dx * dx + dy * dy)
    m = np.clip(1.0 - d, 0.0, 1.0) ** 2.2 * strength
    for i in range(3):
        n[..., i] = n[..., i] * (1 - m) + color[i] * m
    return n


def grain(n, amt=4.0):
    h, w = n.shape[:2]
    g = np.random.normal(0, amt, (h, w, 1)).astype(np.float32)
    return np.clip(n + g, 0, 255)


def vignette(n, k=0.42):
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    mx, my = w / 2, h / 2
    d = np.sqrt(((xx - mx) / mx) ** 2 + ((yy - my) / my) ** 2) / 1.414
    v = np.clip(1.0 - k * (d ** 2.1), 0, 1)[..., None]
    return np.clip(n * v, 0, 255)


def soft(n, radius=60):
    img = Image.fromarray(np.clip(n, 0, 255).astype(np.uint8), 'RGB')
    return np.asarray(img.filter(ImageFilter.GaussianBlur(radius))).astype(np.float32)


def stars(n, count=420):
    h, w = n.shape[:2]
    for _ in range(count):
        x, y = np.random.randint(0, w), np.random.randint(0, h)
        b = 150 + np.random.rand() * 105
        r = 0 if np.random.rand() > .14 else 1
        n[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1] = np.clip(
            n[max(0, y - r):y + r + 1, max(0, x - r):x + r + 1] + b * .5, 0, 255)
    return n


def save(n, name):
    img = Image.fromarray(np.clip(n, 0, 255).astype(np.uint8), 'RGB')
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, name)
    img.save(p, 'JPEG', quality=82, optimize=True, progressive=True)
    print('%-14s %6.1f KB' % (name, os.path.getsize(p) / 1024))


# ---------- 1 极光 ----------
def mk_aurora():
    n = base(W, H, (9, 20, 44), (16, 42, 66), 120)
    n = blob(n, .22, .18, .58, (34, 211, 238), .55)
    n = blob(n, .62, .10, .48, (99, 102, 241), .50)
    n = blob(n, .86, .52, .55, (16, 185, 129), .30)
    n = blob(n, .38, .82, .60, (37, 99, 235), .34)
    n = soft(n, 90)
    # 极光帘幕：竖向拉伸的亮带
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    for cx, amp, col, ph in ((.30, .12, (120, 245, 220), 0.0), (.52, .09, (140, 160, 255), 1.7),
                             (.72, .07, (90, 230, 200), 3.4)):
        wob = np.sin((yy / h) * 6.2 + ph) * amp * w
        d = np.abs(xx - (cx * w + wob)) / (w * .10)
        m = np.clip(1 - d, 0, 1) ** 2.6
        fade = np.clip(1 - yy / (h * .82), 0, 1) ** .7
        m = (m * fade)[..., None] * .55
        for i in range(3):
            n[..., i] = n[..., i] * (1 - m[..., 0]) + col[i] * m[..., 0]
    n = soft(n, 26)
    n = grain(n, 2.4)
    n = vignette(n, .46)
    save(n, 'aurora.jpg')


# ---------- 2 暮色山峦 ----------
def mk_dusk():
    n = base(W, H, (24, 18, 62), (232, 130, 96), 108)
    n = blob(n, .70, .62, .62, (251, 146, 60), .55)
    n = blob(n, .30, .28, .55, (109, 76, 190), .50)
    n = blob(n, .52, .95, .70, (12, 16, 40), .55)
    n = soft(n, 70)
    h, w = n.shape[:2]
    # 三层山脊
    for i, (basey, amp, col, f) in enumerate((
        (.70, .045, (40, 32, 74), 1.4), (.80, .035, (26, 22, 52), 2.1), (.90, .026, (14, 12, 30), 3.0))):
        xs = np.arange(w, dtype=np.float32) / w
        ridge = basey + amp * (np.sin(xs * math.pi * f * 2 + i * 1.3) * .6 +
                               np.sin(xs * math.pi * (f * 3.7) + i) * .4)
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        mask = (yy / h) > ridge[None, :]
        for c in range(3):
            n[..., c] = np.where(mask, n[..., c] * .35 + col[c] * .65, n[..., c])
    # 落日
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt((xx - w * .70) ** 2 + (yy - h * .60) ** 2) / (w * .045)
    sun = np.clip(1 - d, 0, 1) ** .9
    for c, v in enumerate((255, 226, 168)):
        n[..., c] = n[..., c] * (1 - sun) + v * sun
    n = soft(n, 3)
    n = grain(n, 2.2)
    n = vignette(n, .40)
    save(n, 'dusk.jpg')


# ---------- 3 樱粉云雾 ----------
def mk_sakura():
    n = base(W, H, (46, 24, 46), (236, 168, 176), 122)
    n = blob(n, .22, .24, .52, (255, 196, 210), .55)
    n = blob(n, .70, .16, .46, (188, 118, 172), .55)
    n = blob(n, .86, .72, .56, (255, 220, 200), .48)
    n = blob(n, .30, .90, .62, (86, 52, 92), .55)
    n = blob(n, .52, .50, .40, (255, 214, 222), .30)
    n = soft(n, 90)
    # 光斑（焦外散景）：让画面有层次，不再是纯色块
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    spots = [(.18, .58, .085, .30), (.33, .30, .055, .24), (.46, .72, .070, .22),
             (.62, .40, .048, .24), (.72, .84, .062, .20), (.84, .30, .075, .26),
             (.90, .58, .040, .18), (.08, .30, .034, .16), (.55, .14, .030, .16)]
    for cx, cy, r, op in spots:
        d = np.sqrt(((xx - cx * w) / (r * w)) ** 2 + ((yy - cy * h) / (r * w)) ** 2)
        ring = np.clip(1 - np.abs(d - 1) / .22, 0, 1) * .22 + np.clip(1 - d, 0, 1) ** 2.4 * .78
        m = ring * op
        for c, v in enumerate((255, 243, 246)):
            n[..., c] = n[..., c] * (1 - m) + v * m
    n = soft(n, 14)
    # 细雾
    for k in range(3):
        band = np.sin(yy / h * (4.5 + k * 2.4) + xx / w * 1.4 + k * 1.6) * .5 + .5
        m = (band ** 3) * .09
        for c, v in enumerate((255, 232, 240)):
            n[..., c] = n[..., c] * (1 - m) + v * m
    n = soft(n, 12)
    n = grain(n, 2.0)
    n = vignette(n, .44)
    save(n, 'sakura.jpg')


# ---------- 4 水墨青灰 ----------
def mk_ink():
    n = base(W, H, (26, 42, 50), (58, 78, 84), 118)
    # 大面积留白（宣纸的亮部）
    n = blob(n, .34, .34, .78, (146, 166, 168), .40)
    n = blob(n, .64, .26, .55, (172, 188, 184), .22)
    n = blob(n, .88, .82, .70, (18, 30, 36), .55)
    n = soft(n, 90)
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # 墨团：几个不等大的深色斑块叠出不规则笔触（右下重、左上淡）
    blot = [(.74, .66, .42, .62, (10, 18, 24)), (.88, .40, .34, .50, (8, 15, 21)),
            (.54, .88, .40, .46, (14, 22, 28)), (.26, .16, .48, .24, (18, 28, 34)),
            (.10, .70, .30, .20, (22, 32, 38)), (.48, .38, .60, .26, (196, 210, 204))]
    for cx, cy, r, op, col in blot:
        d = np.sqrt(((xx - cx * w) / (r * w)) ** 2 + ((yy - cy * h) / (r * w * .72)) ** 2)
        m = (np.clip(1 - d, 0, 1) ** 1.25) * op
        for c, v in enumerate(col):
            n[..., c] = n[..., c] * (1 - m) + v * m
    n = soft(n, 22)
    # 纸纹
    tex = np.random.normal(0, 1, (h // 2, w // 2)).astype(np.float32)
    tex = np.asarray(Image.fromarray(((tex * 42) + 128).clip(0, 255).astype(np.uint8), 'L')
                     .filter(ImageFilter.GaussianBlur(1.2)).resize((w, h))).astype(np.float32)
    n = n + ((tex - 128) * .11)[..., None]
    n = grain(n, 2.8)
    n = vignette(n, .52)
    save(n, 'ink.jpg')


# ---------- 5 深空星云 ----------
def mk_nebula():
    n = base(W, H, (6, 8, 20), (12, 10, 30), 100)
    n = blob(n, .28, .40, .55, (88, 40, 160), .55)
    n = blob(n, .68, .62, .52, (18, 84, 150), .50)
    n = blob(n, .48, .30, .34, (200, 70, 160), .40)
    n = blob(n, .86, .22, .34, (40, 190, 200), .26)
    n = soft(n, 95)
    h, w = n.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    # 星云丝状亮带
    for k in range(3):
        phase = k * 2.1
        cr = (yy / h) - (0.55 + 0.16 * np.sin(xx / w * 3.1 + phase))
        m = np.clip(1 - np.abs(cr) / .10, 0, 1) ** 3 * .18
        for c, v in enumerate((150, 120, 255) if k != 1 else (90, 200, 235)):
            n[..., c] = n[..., c] * (1 - m) + v * m
    n = soft(n, 22)
    n = stars(n, 520)
    n = grain(n, 1.6)
    n = vignette(n, .55)
    save(n, 'nebula.jpg')


# ---------- 6 晨雾（日间专用浅色） ----------
def mk_dawn():
    n = base(W, H, (240, 247, 255), (194, 215, 240), 118)
    n = blob(n, .22, .24, .58, (255, 255, 255), .55)
    n = blob(n, .80, .16, .52, (255, 247, 237), .42)
    n = blob(n, .58, .80, .60, (176, 203, 233), .32)
    n = soft(n, 110)
    n = grain(n, 1.4)
    n = vignette(n, .10)
    save(n, 'dawn.jpg')


# ---------- 7 亚麻（日间暖米色） ----------
def mk_linen():
    n = base(W, H, (252, 249, 243), (230, 224, 212), 100)
    n = blob(n, .30, .28, .60, (255, 255, 255), .40)
    n = blob(n, .76, .72, .56, (233, 217, 197), .36)
    n = soft(n, 120)
    n = grain(n, 1.2)
    n = vignette(n, .08)
    save(n, 'linen.jpg')


if __name__ == '__main__':
    np.random.seed(20261118)
    mk_aurora()
    mk_dusk()
    mk_sakura()
    mk_ink()
    mk_nebula()
    mk_dawn()
    mk_linen()
    print('done ->', OUT)
