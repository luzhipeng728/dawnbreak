"""清掉怪物 / 领主精灵帧里没抠干净的白底：封闭在腿间 / 光圈里的白块、整块白卡、发光处的白雾（转成半透明）、脚下的黑地线、邻格的碎片，并按清理后的脚底重算锚点
用法：python3 art/tools/spr_clean.py [--dry] [--out 对比图.jpg] [精灵名前缀...]        不写名字 = 全部怪物（跳过 KEEP 里本来就是白色的）
     加 --check 只检查：还有明显白底块的帧列出来，有就退出码 1（test/bossview.mjs 会调用）"""
import sys, os, json, glob, re
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'final', 'spr')
SKIP = ('sword', 'gun', 'mage', 'fighter', 'priest', 'pmsuit', 'mech_', 'farm_')   # 玩家和召唤载具：另一条流水线，没有这个问题
KEEP = {'shaved', 'snYeti', 'snTiger', 'pwLeaver', 'antigrav', 'drill', 'echeverria', 'glarelin', 'helperSnow', 'hilun', 'pwGoo', 'pwLineman', 'pwFlyer', 'pwParis', 'pwPatris', 'rabbit',
        'raidOzOzma', 'raidOzTiamat', 'raidOzSehet', 'raidSiTanna', 'raidSiVita', 'raidAnFogWisp', 'seghart', 'snCharlie', 'snIceWisp', 'snRose', 'tesla'}   # 身上本来就有大片白色 / 散开的零件，人看过：没有白底，不处理
ONLY = {'tgNilbas': 'sig'}   # 白头发的：只处理招牌动作
NOFRAG = {'snRose_throne'}   # 武器是一根横着的细杆、和身体不相连：不清碎片和地线
FEATHER = ('tgNilbas/sigB1', 'tgNilbas/sigB2', 'tgNilbas/sigB3')   # 光晕边缘是硬切的：往里 14 像素渐隐
FILL = {'raidOzOzma': (0.27, 0.5), 'helperSnow': (0, 1), 'raidSiTanna': (0, 0.75), 'raidSiVita': (0.17, 1), 'rabbit': (0, 0.5)}   # 白色的脸 / 衣服被抠穿的
GRAY = {'deSpider'}   # 画面里混进了灰色方块
COPY = {'siroco/sigB4': 'sigB1'}   # 整帧画褪色了，救不回来，用收招的那一帧代替
HALO = ('tgCerberus/sigA',)   # 光晕已经被硬切过一圈：从外缘的亮边也往里反算
LOW = {'deHeadless_rider': 170}   # 白底带灰色渐变的：放宽到这个亮度


def label(m):
    """4 连通分量（按行程合并），返回标号图和数量"""
    H, W = m.shape; lab = np.zeros((H, W), np.int32); par = [0]
    def find(a):
        while par[a] != a: par[a] = par[par[a]]; a = par[a]
        return a
    prev = []
    for y in range(H):
        d = np.diff(np.concatenate(([0], m[y].astype(np.int8), [0]))); s, e = np.where(d == 1)[0], np.where(d == -1)[0]; cur = []
        j = 0
        for a, b in zip(s, e):
            ids = []
            while j < len(prev) and prev[j][1] <= a: j += 1
            k = j
            while k < len(prev) and prev[k][0] < b: ids.append(find(prev[k][2])); k += 1
            if ids:
                r = min(ids)
                for i in ids: par[i] = r
            else: par.append(len(par)); r = len(par) - 1
            lab[y, a:b] = r; cur.append((a, b, r))
        prev = cur
    if len(par) == 1: return lab, 0
    root = np.array([find(i) for i in range(len(par))]); u, inv = np.unique(root, return_inverse=True)
    return inv.reshape(-1)[lab], len(u) - 1


def dil(m, n=1):
    for _ in range(n):
        o = m.copy(); o[1:] |= m[:-1]; o[:-1] |= m[1:]; o[:, 1:] |= m[:, :-1]; o[:, :-1] |= m[:, 1:]; m = o
    return m


def grad(c):
    g = np.zeros(c.shape[:2])
    for ax in (0, 1):
        d = np.abs(np.diff(c, axis=ax)).max(2)
        if ax == 0: g[1:] = np.maximum(g[1:], d); g[:-1] = np.maximum(g[:-1], d)
        else: g[:, 1:] = np.maximum(g[:, 1:], d); g[:, :-1] = np.maximum(g[:, :-1], d)
    return g


def white(arr, low=226, pure=False):
    """白底区域：近白、平坦、成片；颜色要和这一帧最大的那块一致（脸、面具、白衣服有明暗，不会是同一个平的颜色）"""
    c, A = arr[..., :3].astype(float), arr[..., 3]
    f = (A > 200) & (c.min(2) > low) & (c.max(2) - c.min(2) < 12) & (grad(c) < 12)
    lab, n = label(f)
    if not n: return None, 0, None
    cnt = np.bincount(lab.ravel())[1:]; h = arr.shape[0]; need = max(40, 0.0007 * h * h)
    big = int(cnt.argmax()) + 1
    if cnt[big - 1] < need: return None, 0, None
    mean = lambda i: c[lab == i].mean(0)
    bg = mean(big); out = lab == big
    small = cnt[big - 1] < 0.012 * arr.shape[0] * arr.shape[1]
    if low > 200 and (bg.min() < 236 or bg.max() - bg.min() > (3 if small else 6) or c[out].std(0).max() > 5 or small and bg.min() > 251 and not pure): return None, 0, None   # small：发光球的白芯、浅色衣服的一小块，不是白底（白底是 240~250 的灰白）
    if low <= 200:
        for i in np.where(cnt >= need)[0] + 1: out |= lab == i
        return out, int(out.sum()), np.array([246., 246., 246.])
    for i in np.where(cnt >= need * 0.4)[0] + 1:
        if i != big and np.abs(mean(i) - bg).max() < 6 and c[lab == i].std(0).max() < 4: out |= lab == i
    return out, int(out.sum()), bg


def unwhite(arr, m, bg, k=1.0, lit=0.0):
    """把 m 里的像素当成“颜色叠在白底上”反算：越白越透明；lit = 光：保留一些原来的亮度，暗背景上才像在发光"""
    c = arr[..., :3].astype(float); a = np.clip((bg - c).max(2) / (bg.min() * k), 0, 1); a3 = np.maximum(a, 1e-3)[..., None]
    col = np.clip((c - (1 - a3) * bg) / a3, 0, 255) * (1 - lit) + c * lit
    arr[..., :3] = np.where(m[..., None], col, c).astype(np.uint8); arr[..., 3] = np.where(m, np.minimum(arr[..., 3], (a * 255)), arr[..., 3]).astype(np.uint8)


def feet(a):   # 脚底那一截的左右中心
    rows = np.where(a.any(1))[0]; bot = rows.max() + 1; return float(np.median(np.where(a[max(0, bot - int((bot - rows.min()) * 0.12)):bot])[1]))


def stance(sd, meta):   # 站姿里锚点相对身体中心的偏移
    F = meta and meta['frames'].get('idle'); p = os.path.join(sd, 'idle.webp')
    if not F or not os.path.exists(p): return None
    a = np.array(Image.open(p).convert('RGBA'))[..., 3] > 40; return F['ax'] * a.shape[1] / F['w'] - float(np.median(np.where(a)[1]))


def clean(im, key, meta, body=None):
    arr = np.array(im.convert('RGBA')); H, W = arr.shape[:2]; note = []; name, fn = key.split('/')
    if name in ONLY and not fn.startswith(ONLY[name]): return None
    if name in GRAY:
        c = arr[..., :3].astype(int); g = (np.abs(c - 128).max(2) < 9) & (arr[..., 3] > 200) & (grad(c.astype(float)) < 8); lab, n = label(g); cnt = np.bincount(lab.ravel()); cnt[0] = 0
        for i in np.where(cnt > 60)[0]: arr[dil(lab == i, 2), 3] = 0; note.append('灰块')
    A0 = arr[..., 3] > 40; rows = np.where(A0.any(1))[0]
    if not len(rows): return None
    bot0 = rows.max() + 1
    tot = 0
    for step in range(5):   # 擦掉一块之后，被它隔开的下一块才认得出来
        m, n, bg = white(arr, LOW.get(name, 226), name.startswith('sirocoRaid') and name != 'sirocoRaidCinder'); halo = key.startswith(HALO) and not step
        if not n and not halo: break
        tot += n
        if not n: m, bg = np.zeros((H, W), bool), np.array([246., 246., 246.])
        # 光：从白底出发，顺着平缓的渐变往外走（亮的、没有硬边的），这些按白底反算成半透明
        c = arr[..., :3].astype(float); ok = (grad(c) < 22) & (c.max(2) > 214) & (arr[..., 3] > 60); glow = dil(m, 2) & (arr[..., 3] > 0)
        if halo: glow |= dil(arr[..., 3] < 40, 3) & (arr[..., 3] > 0) & (c.max(2) > 225) & (c.min(2) > 110); ok &= c.min(2) > 70   # 只清外圈的白雾，眼睛那团光不动
        for _ in range(400):
            g2 = glow | (dil(glow) & ok)
            if (g2 == glow).all(): break
            glow = g2
        rim = dil(glow, 2) & ~glow & (arr[..., 3] > 0)
        unwhite(arr, glow & ~m, bg, 0.7, 0.5); unwhite(arr, rim, bg, 0.6); arr[m, 3] = 0
        arr[..., 3] = np.where((arr[..., 3] < 16), 0, arr[..., 3])
    if tot or key.startswith(HALO): note.append(f'白底 {tot}')
    if key in FEATHER:
        c = arr[..., :3]; d = np.zeros((H, W)); e = arr[..., 3] > 40
        for _ in range(14): d += e; e = e & ~dil(~e)
        lt = (c.max(2) > 225) & (c.min(2) > 110); arr[..., 3] = np.where(lt, arr[..., 3] * np.minimum(1, d / 14), arr[..., 3]).astype(np.uint8); note.append('光晕渐隐')
    # 脚下的地线：很薄、很平、灰黑色、在脚底那一条
    A = arr[..., 3] > 60; lab, n = label(A)
    if not n: return None
    F = meta['frames'].get(fn) if meta else None
    c = arr[..., :3].astype(int); gray = (c.max(2) - c.min(2) < 26) | (arr[..., 3] < 130)
    A = arr[..., 3] > 8; up = np.zeros((H, W), int); dn = np.zeros((H, W), int)
    for y in range(H): up[y] = np.where(A[y], (up[y - 1] if y else 0) + 1, 0)
    for y in range(H - 1, -1, -1): dn[y] = np.where(A[y], (dn[y + 1] if y < H - 1 else 0) + 1, 0)
    thin = A & (up + dn - 1 <= max(4, round(H * 0.032))) & gray & (np.arange(H)[:, None] > H * 0.55)
    cut = np.zeros((H, W), bool); hw = max(3, round(H * 0.02))
    for _ in range(0 if name in NOFRAG else 3):   # 有的画了两条
        t = thin & ~cut; cover = np.array([t[max(0, y - hw):y + hw + 1].any(0).sum() for y in range(H)]); y0 = int(t.sum(1).argmax())
        if cover[y0] < W * 0.14: break
        r0, r1 = max(0, y0 - hw), y0 + hw + 1; cut[r0:r1] |= t[r0:r1]
        free = ~A[max(0, r0 - 2)]; cut[r0:r1, free] |= (A & gray)[r0:r1, free]   # 上面没有身体的那几列，整段都是线
    if cut.sum() > 20:
        arr[cut, 3] = 0; note.append(f'地线 {int(cut.sum())}')
        soft = dil(cut, 2) & (arr[..., 3] < 150); arr[soft, 3] = 0
    # 邻格碎片：碰到画面边缘 / 整个在脚底以下、又不和身体相连的小块
    lab, n = label(arr[..., 3] > 110)
    cnt = np.bincount(lab.ravel()); cnt[0] = 0; main = int(cnt.argmax()); my = np.where(lab == main)[0]; mb = my.max()
    frag = 0
    for i in range(1, n + 1):
        if i == main or cnt[i] > cnt[main] * 0.25 or name in NOFRAG: continue
        ys, xs = np.where(lab == i)
        edge = xs.min() <= 2 or xs.max() >= W - 3 or ys.max() >= H - 3 or ys.min() <= 1
        if (edge and note) or ys.max() > mb + 4: arr[dil(lab == i, 2) & (lab != main), 3] = 0; frag += int(cnt[i])
    if frag > 12: note.append(f'碎片 {frag}')
    if not note: return None
    arr[arr[..., 3] == 0] = 0
    # 锚点：以前把白底、地线、碎片也算进脚底了。走 / 跑 / 站本来就对得稳，左右不动；其余的帧新旧两个中心里挑离站姿更近的
    an = None
    if F:
        k = F['w'] / W; a = arr[..., 3] > 40; lift = F['ay'] / k - bot0; ax, ay = F['ax'] / k, F['ay'] / k
        if -4 < lift < 10: ay = np.where(a.any(1))[0].max() + 1 + lift   # 浮空的怪锚点不在脚底，不动
        if body is not None and not re.match('idle|walk|run', fn) and abs(ax - feet(A0)) < 3:
            bm = float(np.median(np.where(a)[1])); nx = feet(a); ax = nx if abs(nx - bm - body) < abs(ax - bm - body) - 2 else ax
        an = {**F, 'ax': round(float(ax * k), 1), 'ay': round(float(ay * k), 1)}
        if an['ay'] != F['ay'] or an['ax'] != F['ax']: note.append(f'锚点 {F["ax"]},{F["ay"]} → {an["ax"]},{an["ay"]}')
    return Image.fromarray(arr, 'RGBA'), an, '，'.join(note)


def fill(im, key):
    """以前抠图把白色的脸 / 衣服也当成白底抠穿了：把这些封闭的洞补回白色。y 范围是按身高的比例（只补那一段，别把胳膊和身体之间真正的空隙填上）"""
    name = key.split('/')[0]
    if name not in FILL: return None
    arr = np.array(im.convert('RGBA')); H, W = arr.shape[:2]; lo, hi = FILL[name]; lab, n = label(np.pad(arr[..., 3] < 128, 1, constant_values=True)); lab = lab[1:-1, 1:-1]
    out = np.pad(lab, 1, constant_values=0)[1:-1, 1:-1]; edge = set(np.unique(np.concatenate((lab[0], lab[-1], lab[:, 0], lab[:, -1])))); cnt = np.bincount(out.ravel()); tot = 0
    m = np.zeros((H, W), bool)
    for i in range(1, n + 1):
        if i in edge or i >= len(cnt) or cnt[i] < 4: continue
        y = np.where(lab == i)[0].mean() / H
        if lo <= y <= hi: m |= lab == i; tot += int(cnt[i])
    if tot < 20: return None
    z = dil(m, 2); a = arr[..., 3:4] / 255.0; base = np.array([246., 245., 250.]); arr[..., :3] = np.where(z[..., None], arr[..., :3] * a + base * (1 - a), arr[..., :3]).astype(np.uint8); arr[..., 3] = np.where(z, 255, arr[..., 3])
    return Image.fromarray(arr, 'RGBA'), None, f'补洞 {tot}'


def names(pre):
    for n in sorted(os.listdir(ROOT)):
        if not os.path.isdir(os.path.join(ROOT, n)) or n.split('@')[0] in SKIP or n.startswith(('mech_', 'farm_')) or n in KEEP and n not in FILL: continue
        if pre and not n.startswith(tuple(pre)): continue
        yield n


def main():
    av = sys.argv[1:]; dry, check = '--dry' in av, '--check' in av; out = av[av.index('--out') + 1] if '--out' in av else None
    pre = [a for i, a in enumerate(av) if not a.startswith('--') and not (i and av[i - 1] == '--out')]
    pairs, bad = [], []
    for n in names(pre):
        sd = os.path.join(ROOT, n); j = os.path.join(sd, 'spr.json'); meta = json.load(open(j)) if os.path.exists(j) else None; ch = 0; body = stance(sd, meta)
        for f in sorted(glob.glob(os.path.join(sd, '*.webp'))):
            fn = os.path.basename(f)[:-5]; im = Image.open(f)
            if check:
                if n in KEEP or n in ONLY and not fn.startswith(ONLY[n]): continue
                _, w, _ = white(np.array(im.convert('RGBA')))
                if w > 0.006 * im.height * im.height: bad.append(f'{n}/{fn} {w}')
                continue
            if f'{n}/{fn}' in COPY:
                s = COPY[f'{n}/{fn}']
                if not dry and open(f, 'rb').read() != (b := open(os.path.join(sd, s + '.webp'), 'rb').read()): open(f, 'wb').write(b); meta['frames'][fn] = meta['frames'][s]; ch += 1; print(f'{n}/{fn}: 换成 {s}')
                continue
            r = fill(im, f'{n}/{fn}') if n in FILL else clean(im, f'{n}/{fn}', meta, body)
            if not r: continue
            ch += 1; print(f'{n}/{fn}: {r[2]}'); pairs.append((f'{n}/{fn}', im.convert('RGBA'), r[0]))
            if dry: continue
            r[0].save(f, 'WEBP', quality=80, method=6)
            if r[1]: meta['frames'][fn] = r[1]
        if ch and not dry and meta: json.dump(meta, open(j, 'w'), indent=1)
    if check:
        print('\n'.join(bad) or '没有残留白底'); sys.exit(1 if bad else 0)
    if out and pairs:
        S = 150; cols = 12; rows = (len(pairs) * 2 + cols - 1) // cols; sh = Image.new('RGB', (cols * S, rows * (S + 12)), (70, 40, 100)); d = ImageDraw.Draw(sh)
        for i, (k, a, b) in enumerate(pairs):
            for q, im in enumerate((a, b)):
                s = min(S / im.width, S / im.height); t = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s)))); x, y = (i * 2 + q) % cols * S, (i * 2 + q) // cols * (S + 12)
                sh.paste(t, (x, y + 11), t); d.text((x + 1, y), k if not q else '->', fill=(255, 255, 0))
        sh.save(out, quality=86); print('对比图', out)


main()
