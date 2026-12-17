"""音效流水线：CC0 录音 → 按配方叠层、裁切、统一响度 → audio/final/{battle,world}.mp3 + bank.json。

用法（在仓库根目录）：
  python3 audio/tools/build_sfx.py --fetch      # 先按 audio/sources.json 把缺的录音下到 audio/src（不进 git），再打包
  python3 audio/tools/build_sfx.py              # 打包；配方在 audio/tools/recipes.py
  python3 audio/tools/build_sfx.py --wav 目录   # 另外把每个音效导出成单独的 WAV，方便试听
需要 ffmpeg 和 numpy；个别素材是 7z，用 macOS 自带的 tar 解。配方写法见 recipes.py 开头。
"""
import json, os, re, shutil, subprocess, sys, urllib.parse, urllib.request, wave, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'src'), os.path.join(ROOT, 'final')
SR = 44100
EXT = ('.wav', '.ogg', '.mp3', '.flac')
SOURCES = json.load(open(os.path.join(ROOT, 'sources.json'), encoding='utf-8'))


def fetch():
    for s in SOURCES:
        done = os.path.join(SRC, s['slug'])
        if os.path.isdir(done) and os.listdir(done):
            continue
        d = done + '.part'   # 全下好、解好了才改成正式名字，断过的下次从头来
        shutil.rmtree(d, ignore_errors=True)
        os.makedirs(d)
        for url in s['files']:
            fn = re.sub(r'[^\w.-]+', '_', urllib.parse.unquote(url.rsplit('/', 1)[1]))
            p = os.path.join(d, fn)
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=180) as r, open(p, 'wb') as w:
                w.write(r.read())
            if fn.lower().endswith('.zip'):
                with zipfile.ZipFile(p) as z:
                    for n in z.namelist():
                        if n.lower().endswith(EXT) and '__MACOSX' not in n and not os.path.basename(n).startswith('._'):
                            t = os.path.join(d, n)
                            if not os.path.abspath(t).startswith(os.path.abspath(d) + os.sep):
                                raise SystemExit('压缩包里有越界路径：' + n)
                            os.makedirs(os.path.dirname(t), exist_ok=True)
                            open(t, 'wb').write(z.read(n))
                os.remove(p)
            elif fn.lower().endswith('.7z'):
                subprocess.run(['tar', '-xf', fn], cwd=d, check=True)
                os.remove(p)
        if os.path.isdir(done):
            os.rmdir(done)
        os.rename(d, done)
        print('下载', s['slug'])


INDEX = {}


def build_index():
    for s in SOURCES:
        d = os.path.join(SRC, s['slug'])
        for dp, ds, fs in os.walk(d):
            ds.sort(reverse=True)   # 同名的取先遇到的那份：固定顺序，换台机器结果也一样
            for f in sorted(fs):
                if f.lower().endswith(EXT) and not f.startswith('._') and '__MACOSX' not in dp:
                    rel = os.path.relpath(os.path.join(dp, f), d)
                    stem = re.sub(r'\.(wav|ogg|mp3|flac)$', '', rel, flags=re.I)
                    stem = re.sub(r'\.(wav|ogg|mp3|flac)$', '', stem, flags=re.I)
                    parts = stem.split(os.sep)
                    for i in range(len(parts)):   # 写文件名就行；重名时往前多写一级目录
                        INDEX.setdefault((s['as'], '/'.join(parts[i:]).replace(' ', '_')), os.path.join(dp, f))


CACHE = {}


def load(key):
    if key not in CACHE:
        p = INDEX.get(tuple(key.split(':', 1)))
        if not p:
            raise SystemExit('找不到录音 ' + key)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        a = np.frombuffer(raw, np.float32).astype(np.float64)
        CACHE[key] = a / max(1e-6, np.abs(a).max())
    return CACHE[key]


def takes(a, thr=-34, gap=0.12):
    """一条里录了好多声：按静音切开"""
    w, t = 220, 10 ** (thr / 20)
    n = len(a) // w
    e = np.abs(a[:n * w]).reshape(n, w).max(1) > t
    out, i = [], 0
    while i < n:
        if not e[i]:
            i += 1
            continue
        j = i
        q = 0
        while j < n and q < gap * SR / w:
            q = 0 if e[j] else q + 1
            j += 1
        s, z = i * w, (j - q) * w
        if z - s >= 0.05 * SR:
            out.append(a[max(0, s - 100):min(len(a), z + 1500)])
        i = j
    return out


def trim(a, thr=0.012):
    on = np.nonzero(np.abs(a) > thr * np.abs(a).max())[0]
    return a[max(0, on[0] - 40):on[-1] + 1] if len(on) else a


def band(a, hp=0.0, lp=0.0):
    F = np.fft.rfft(a, len(a) + 2048)
    f = np.fft.rfftfreq(len(a) + 2048, 1 / SR)
    if hp:
        F = F / np.sqrt(1 + (hp / np.maximum(f, 1)) ** 4)
    if lp:
        F = F / np.sqrt(1 + (f / lp) ** 4)
    return np.fft.irfft(F)[:len(a)]


def layer(spec, seg):
    tk = spec.split()
    key, o = tk[0], dict(g=0.0, r=1.0, at=0.0, hp=0, lp=0)
    n = None
    if '~' in key:
        key, n = key.split('~')
    a = load(key)
    if n:
        a = takes(a, *seg.get(key, ()))[int(n) - 1]
    a = trim(a)
    for t in tk[1:]:
        if t == 'rev':
            a = a[::-1]
        elif t[0] == 'c':
            s, d = map(float, t[1:].split('+'))
            a = a[int(s * SR):int((s + d) * SR)].copy()
            k = min(len(a) // 3, int(0.05 * SR))
            a[-k:] *= np.linspace(1, 0, k)
            if s > 0:
                k = min(len(a) // 4, int(0.006 * SR))
                a[:k] *= np.linspace(0, 1, k)
        elif t[0] == '@':
            o['at'] = float(t[1:])
        elif t[:2] in ('hp', 'lp'):
            o[t[:2]] = float(t[2:])
        else:
            o[t[0]] = float(t[1:])
    if o['r'] != 1:
        a = np.interp(np.arange(0, len(a) - 1, o['r']), np.arange(len(a)), a)
    if o['hp'] or o['lp']:
        a = band(a, o['hp'], o['lp'])
    a = a / max(1e-6, np.abs(a).max()) * 10 ** (o['g'] / 20)
    return np.concatenate([np.zeros(int(o['at'] * SR)), a])


def loud(a):
    """响度（近似 K 计权）：100 毫秒窗里最响的一段，单位 dB"""
    F = np.fft.rfft(a, len(a) + 4410)
    f = np.fft.rfftfreq(len(a) + 4410, 1 / SR)
    F *= 1 / np.sqrt(1 + (70 / np.maximum(f, 1)) ** 4) * (1 + 0.58 / (1 + (1500 / np.maximum(f, 1)) ** 2))
    e = np.fft.irfft(F) ** 2
    w = int(0.1 * SR)
    c = np.cumsum(np.concatenate([np.zeros(w), e]))
    return 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12)


def render(rec, seg, fade=0.03):
    L = [layer(s.strip(), seg) for s in rec.split('|')]
    a = np.zeros(max(map(len, L)))
    for x in L:
        a[:len(x)] += x
    a = trim(a, 0.008)
    a *= 10 ** ((-15 - loud(a)) / 20)
    a = np.where(np.abs(a) < 0.7, a, np.sign(a) * (0.7 + 0.25 * np.tanh((np.abs(a) - 0.7) / 0.25)))   # 软限幅，不削波
    k = min(len(a) // 3, int(fade * SR))
    a[-k:] *= np.linspace(1, 0, k) ** 2
    return a


def pack(name, R, seg, kbps, wavdir):
    """拼成一条：开头 0.1 秒处一声极短的脉冲，播放端用它校正各浏览器解码 MP3 多出来的开头空白"""
    jobs = [(k, v) for k, (_, L) in R.items() for v in L]
    with ThreadPoolExecutor(8) as ex:
        for _ in ex.map(load, sorted({s.split()[0].split('~')[0] for _, v in jobs for s in v.split('|')})):
            pass
    head = np.zeros(int(0.25 * SR))
    head[int(0.1 * SR):int(0.1 * SR) + 30] = 0.9
    buf, pos, bank = [head], len(head), {}
    for k, (gain, L) in R.items():
        bank[k] = {'g': gain, 'v': []}
        for i, v in enumerate(L):
            a = render(v, seg)
            if wavdir:
                with wave.open(os.path.join(wavdir, f'{k}.{i + 1}.wav'), 'wb') as w:
                    w.setparams((1, 2, SR, 0, 'NONE', ''))
                    w.writeframes((a * 32767).astype('<i2').tobytes())
            bank[k]['v'].append([round(pos / SR, 4), round(len(a) / SR, 3)])
            gap = np.zeros(int(0.06 * SR))
            buf += [a, gap]
            pos += len(a) + len(gap)
    pcm = np.concatenate(buf)
    p = os.path.join(OUT, name + '.tmp.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', p], input=pcm.astype(np.float32).tobytes(), check=True)
    print(f'{name}: {len(R)} 个音效 {len(jobs)} 个变体，{len(pcm) / SR:.1f} 秒，{os.path.getsize(p) / 1024:.0f} KB')
    return bank


if __name__ == '__main__':
    if '--fetch' in sys.argv:
        fetch()
    wd = sys.argv[sys.argv.index('--wav') + 1] if '--wav' in sys.argv else None
    if wd:
        os.makedirs(wd, exist_ok=True)
    build_index()
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    import recipes as R
    os.makedirs(OUT, exist_ok=True)
    bank = {'battle': pack('battle', R.BATTLE, R.SEG, 96, wd), 'world': pack('world', R.WORLD, R.SEG, 64, wd)}
    for k in bank:   # 两个包都成了才一起换上，录音和目录不会对不上
        os.replace(os.path.join(OUT, k + '.tmp.mp3'), os.path.join(OUT, k + '.mp3'))
    with open(os.path.join(OUT, 'bank.json'), 'w', encoding='utf-8') as f:
        json.dump(bank, f, separators=(',', ':'))
        f.write('\n')
