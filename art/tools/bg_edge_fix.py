#!/usr/bin/env python3
"""交界带修整：清掉被栏杆 / 篱笆 / 枝杈包住、去背时没去掉的白底；顶上带一条黑线、没按内容裁高的交界带重新裁高并重算底部渐隐；整条背景没去掉的顶上渐隐。
直接读写 art/final/bg/<主题>_edge.webp（大部分 AI 原图已不在本机）。bgs.py / region_art.py 的 bgcut 不会调它，重新切交界带之后要再跑一遍。
存盘前先压一遍再查一遍（有损压缩会在挖过的地方边上冒出新的浅色点），查到不再变为止，所以重复跑不会再改动。
用法：python3 art/tools/bg_edge_fix.py [主题 ...] [--check 只量不写] [--out 目录]"""
import io, os, sys
from collections import deque
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from prep import dilate
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BG = os.path.join(ROOT, 'final', 'bg')
# 主题 → (白块最小面积, 雪地)。面积按交界带 1400 宽时的像素算；白石头、白灯芯、白脸多的图把门槛调到比它们大。
# 雪地（True）：离外轮廓 4 像素以内的白块是盖在栏杆、石头顶上的积雪，不挖。
# 登记前先看一眼：蜘蛛网（deCave）、白雾（raidOzHorror）、积雪（snRidge）本来就是白的；雪原小镇（snTown）栏杆缝和栏杆顶的积雪连成一片分不开，挖了满是破洞，都不登记
HOLES = {'siroRaidGate': (40, None), 'siroRaidMirror': (120, None), 'siroRaidCoffin': (40, None), 'backstreet': (40, None), 'deNeipera': (40, None), 'forestDark': (40, None), 'gtCamp': (40, None), 'magicGuild': (200, None), 'ruinsDark': (40, None),
         'ruins': (200, None), 'ruinsPoison': (200, None), 'skyHall': (300, None), 'tgDesert': (40, None), 'trPort': (60, None), 'westcoast': (60, None),
         'seriaRoom': (300, None), 'campFire': (400, None), 'gtSouthBoss': (300, None), 'snPalace': (500, True)}
# 整条背景没去掉（不透明的云天一直顶到最上面，顶边是一条直线）：上面这么多比例渐隐掉
FADE_TOP = {'raidAnFog': 0.45}
SOLID = 128   # 渐隐区里很淡的白不算（挖了反而是一道暗缺口）


def white(a, thr=240):
    rgb = a[..., :3].astype(np.int16)
    return (rgb.min(-1) >= thr) & (rgb.max(-1) - rgb.min(-1) <= 10) & (a[..., 3] >= SOLID)


def comps(M):
    h, w = M.shape; seen = np.zeros_like(M, bool)
    for y0, x0 in zip(*np.nonzero(M)):
        if seen[y0, x0]: continue
        seen[y0, x0] = True; q = deque([(y0, x0)]); ys, xs = [], []
        while q:
            y, x = q.popleft(); ys.append(y); xs.append(x)
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < h and 0 <= nx < w and M[ny, nx] and not seen[ny, nx]: seen[ny, nx] = True; q.append((ny, nx))
        yield np.array(ys), np.array(xs)


def bleed(a, hole, n=4):
    """挖掉的地方颜色换成旁边的（四邻平均往里填 n 圈），免得有损压缩把白色渗到边上"""
    rgb = a[..., :3].astype(np.float32); K = (a[..., 3] > 0).astype(np.float32)
    for _ in range(n):
        pv = np.pad(rgb * K[..., None], ((1, 1), (1, 1), (0, 0))); pk = np.pad(K, 1)
        s = pv[:-2, 1:-1] + pv[2:, 1:-1] + pv[1:-1, :-2] + pv[1:-1, 2:]; c = pk[:-2, 1:-1] + pk[2:, 1:-1] + pk[1:-1, :-2] + pk[1:-1, 2:]
        new = hole & (K == 0) & (c > 0)
        if not new.any(): break
        rgb[new] = s[new] / c[new][:, None]; K[new] = 1
    a[..., :3] = rgb.astype(np.uint8)


def clear_holes(a, min_area, snow=False):
    """白块整块变透明，再往外吃两圈浅色的抗锯齿边（只从挖掉的地方往外长，不碰本来就透明的外轮廓）；挖掉的地方颜色换成旁边的，免得压缩时白色渗出来"""
    W = white(a); hole = np.zeros(W.shape, bool); n = 0; rgb = a[..., :3].astype(np.int16)
    near = a[..., 3] < 20
    for _ in range(4 if snow else 0): near = dilate(near)
    for ys, xs in comps(W):
        if len(ys) < min_area or (snow and near[ys, xs].any()): continue
        hole[ys, xs] = True; n += len(ys)
    if not n: return 0
    light = (rgb.min(-1) >= 190) & (rgb.max(-1) - rgb.min(-1) <= 40)
    for _ in range(1 if snow else 2):
        g = dilate(hole) & light & ~hole & (a[..., 3] > 0)
        if not g.any(): break
        hole |= g; n += int(g.sum())
    a[..., 3] = np.where(hole, 0, a[..., 3]); bleed(a, hole)
    return n


def ramp(h):
    f0 = round(h * 0.65); r = np.ones(h, np.float32); r[f0:] = np.linspace(1, 0, h - f0); return r


def fix_top(a):
    """顶上几行是不透明的近黑线：去掉；按原高度把底部 35% 的渐隐还原，按内容裁高（有一个像素就算），再重算渐隐"""
    A = a[..., 3]
    if not (A[0].mean() > 200 and a[0, :, :3].max() < 40): return a, False
    h = a.shape[0]
    for y in range(min(8, h)):
        if A[y].mean() > 120 and a[y, :, :3].max() < 60: A[y] = 0
    al = np.clip(A.astype(np.float32) / np.maximum(ramp(h), 0.15)[:, None], 0, 255)
    top = max(0, int(np.nonzero((al > 30).any(1))[0][0]) - 4)
    b = a[top:].copy(); b[..., 3] = (al[top:] * ramp(b.shape[0])[:, None]).astype(np.uint8)
    return b, True


def fade_top(a, k):
    """不透明一直顶到最上面的：上面 k 这一截从全透明渐变到原样（平滑曲线）"""
    if a[:6, :, 3].mean(1).max() < 200: return False
    h = round(a.shape[0] * k); t = np.linspace(0, 1, h, dtype=np.float32); r = t * t * (3 - 2 * t)
    a[:h, :, 3] = (a[:h, :, 3].astype(np.float32) * r[:, None]).astype(np.uint8); return True


def main():
    check = '--check' in sys.argv; out = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else BG
    args = [x for x in sys.argv[1:] if not x.startswith('--') and x != out]
    names = args or sorted(f[:-10] for f in os.listdir(BG) if f.endswith('_edge.webp'))
    for t in names:
        p = os.path.join(BG, f'{t}_edge.webp'); a = np.array(Image.open(p).convert('RGBA')); h0 = a.shape[0]
        holes = lambda a: clear_holes(a, *HOLES[t]) if t in HOLES else 0
        a, cut = fix_top(a); faded = t in FADE_TOP and fade_top(a, FADE_TOP[t]); n = holes(a)
        if not (cut or faded or n): continue
        for _ in range(6):
            buf = io.BytesIO(); Image.fromarray(a, 'RGBA').save(buf, 'WEBP', quality=72, method=6); a = np.array(Image.open(buf).convert('RGBA')); k = holes(a)
            if not k: break
            n += k
        else:
            sys.exit(f'{t}: 压了 6 遍还在冒白块，没存')
        print(f'{t}:' + (f' 高 {h0} → {a.shape[0]}' if cut else '') + (' 顶上渐隐' if faded else '') + (f' 清掉白块 {n} 像素' if n else ''))
        if not check: os.makedirs(out, exist_ok=True); open(os.path.join(out, f'{t}_edge.webp'), 'wb').write(buf.getvalue())


if __name__ == '__main__':
    main()
