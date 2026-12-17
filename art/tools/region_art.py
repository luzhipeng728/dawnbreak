#!/usr/bin/env python3
"""区域美术流水线：读区域 spec（src/content/regions/<id>.js，经 region_spec.mjs 导出成 JSON），一条命令批量出图。
复用 sky_art.py（生图 / 动作表 / 切帧 / 背景裁切）、jobs.py（画风常量与背景提示词）、worldprep.py（NPC / 门去背）、
gear_icons.py（史诗图标画风与切图）、summon_scale.py（比例校正）、summon_outline.py（描边），不修改它们。

  region_art.py <id> [阶段] [--only 前缀] [--dry]
阶段（不写 = all，按顺序全跑；每一步都跳过已存在的输出，可以断点续跑）：
  refs     怪物 / 领主参考立绘            → <主仓库>/art/src/regions/<id>/<名字>_ref.png（形态角色以本体的参考图为底图生图）
  bg       背景远景 + 地面（每个主题）      → <主仓库>/art/src/regions/<id>/bg/<主题>_{far,floor}.png
  review1  第一次审图：所有参考立绘 + 一张背景样例 → <主仓库>/art/src/regions/<id>/review_refs.png
  sheets   动作表 walk / run / act / more → .../sheets2/<名字>_<表>.png
  sig      招牌动作表（art.chars.<名字>.sig 写了两招的角色，每个 1 张 3×3：sigA1-4 / sigB1-4 / rage）→ .../sheets2/<名字>_sig.png
  cut      切帧 → art/final/spr/<名字>/*.webp + spr.json（预览 .../cut/）
  norm     比例校正（act / more 表和走路表比例不一致时缩放，summon_scale.py 的判定）
  sigcut   招牌动作表切帧，加进已有的精灵（不动别的帧；比例按已有的 act / more 帧对齐，已描边的精灵同样描边）
  outline  描边（spec 里写了 outline 颜色的角色，只跑一次）
  edge     交界带（以远景为参考）         → .../bg/<主题>_edge.png
  bgcut    背景裁切 → art/final/bg/<主题>_{far,floor,edge}.webp
  world    NPC 立绘 + 地下城门 + 领主房摆设（art.props）→ <主仓库>/art/src/world/*.png → art/final/world/*.webp
  icons    史诗 / 任务道具图标（每 6 个一张表）→ art/final/icon/
  review   最终审图：游戏比例的整张区域联系表 + 纯绿 / 品红检查 → .../review_final.png（有招牌动作 / 形态的也一起摆上）
生图并发最多 2；429 退避。规则：帧里不画特效（烟、火花、光束、速度线都由游戏运行时画），任何地方不用纯绿和品红。
领主差异化（docs/BOSS_PLAN.md §3.3 / §4.1）：
  art.chars.<名字>.sig   = ['招式 A 的动作（英文，同 atk / cast 的写法）', '招式 B 的动作'] + 可选 rage（狂暴帧的描述）→ sig / sigcut 两个阶段
  art.chars.<名字>.forms = { <形态>: { desc, h, sheets?, hold?, atk?, cast?, low?, sig?, scale? } } → 第二套精灵 <名字>_<形态>，
      和普通角色一样走 refs / sheets / cut / norm / outline / review（没写的字段沿用本体）；--only <名字>_<形态> 只做这一个形态
  --dry：只打印要生成 / 要切的东西（提示词开头、参考图、输出路径），不调生图、不写文件（区域块写完描述先用它自查）
"""
import os, sys, json, subprocess, argparse, time, colorsys
from concurrent.futures import ThreadPoolExecutor, as_completed
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from PIL import Image, ImageDraw, ImageFont
import sky_art as A

TOOLS = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(TOOLS))
A.PAR = int(os.environ.get("PAR", 2))   # 生图并发（PAR=5 python3 ... 可调高）
A.BACKOFF = 90
NOFX = (' No visual effects at all: no smoke, no sparks, no magic glow trails, no beams, no motion lines or speed lines (the game adds effects at runtime).'
        ' Do not use pure green or magenta anywhere.')
QUAD_POSE = 'Strict side view profile facing RIGHT, standing on all four legs in a neutral relaxed pose, every leg clearly separated and visible.'
CYCLES = {   # 没有两条腿的角色：自定义走 / 跑循环（spec 里 cycle: 名字）
    'trot': {'walk': ['walking on four legs, front near leg and back far leg stepping forward', 'walking on four legs, body lowest, weight on the front legs', 'walking on four legs, legs passing under the body',
                      'walking on four legs, body highest', 'walking on four legs, front far leg and back near leg stepping forward', 'walking on four legs, body lowest again',
                      'walking on four legs, legs passing under the body again', 'walking on four legs, body highest again'],
             'run': ['galloping, front legs reaching forward, back legs pushing off behind', 'galloping, all four legs gathered under the body', 'galloping, body stretched fully in mid-air',
                     'galloping, front legs landing', 'galloping, front legs reaching forward again', 'galloping, legs gathered under the body again', 'galloping, stretched in mid-air again', 'galloping, front legs landing again']},
    'roll': {'walk': ['rolling forward slowly, wheels or treads turning', 'rolling forward, body bouncing slightly up', 'rolling forward, wheels or treads turning again', 'rolling forward, body settling down',
                      'rolling forward slowly, exhaust puffing', 'rolling forward, body bouncing slightly up again', 'rolling forward, wheels or treads turning', 'rolling forward, body settling down again'],
             'run': ['speeding forward fast, leaning forward', 'speeding forward fast, front lifted slightly', 'speeding forward fast, bouncing over a bump', 'speeding forward fast, landing',
                     'speeding forward fast, leaning forward again', 'speeding forward fast, front lifted again', 'speeding forward fast, bouncing again', 'speeding forward fast, landing again']},
    'hop': {'walk': ['resting flat and wide on the ground, slightly squashed', 'squashing down lower, gathering to hop', 'stretching upward tall, just leaving the ground', 'in mid-air, round and slightly stretched',
                     'in mid-air at the top of a small hop', 'coming down, bottom stretched toward the ground', 'landing, squashed very flat and wide', 'bouncing back to its round resting shape'],
            'run': ['squashed low leaning forward, gathering to leap', 'launching forward, stretched long diagonally', 'flying forward in mid-air, stretched', 'flying forward at the top of the leap, round',
                    'coming down forward, stretched toward the ground', 'landing squashed flat and wide', 'rebounding forward, half squashed', 'launching forward again, stretched long diagonally']},
    'crawl': {'walk': ['crawling on many legs, front legs reaching forward', 'crawling, body lowest, legs spread wide', 'crawling, middle legs passing under the body', 'crawling, body slightly raised',
                       'crawling, back legs pushing, front legs reaching forward again', 'crawling, body lowest again', 'crawling, legs passing under the body again', 'crawling, body raised again'],
              'run': ['scuttling fast, front legs stretched far forward', 'scuttling fast, legs bunched under the body', 'scuttling fast, body lunging forward low', 'scuttling fast, front legs landing',
                      'scuttling fast, front legs stretched forward again', 'scuttling fast, legs bunched again', 'scuttling fast, lunging forward again', 'scuttling fast, landing again']},
}


DRY = False   # --dry：只打印，不生图、不写文件
SIG_NAMES = ['sigA1', 'sigA2', 'sigA3', 'sigA4', 'sigB1', 'sigB2', 'sigB3', 'sigB4', 'rage']
FORM_KEEP = ('hold', 'atk', 'cast', 'low', 'cycle', 'fly', 'hover', 'holes', 'outline')   # 形态角色没写就沿用本体的字段
FORMS = {}   # 形态角色名 → (本体名, 形态名)


def load_spec(rid):
    """区域 id → 读 src/content/regions/<id>.js；也可以直接给一个 .json（格式同导出的 spec，至少 id + art.chars；
    给不在区域 spec 里的老领主出招牌动作表 / 形态用，例：{ "id": "sky", "art": { "chars": { "lucas": { "h": 124, "desc": "...", "sig": [...] } } } }）"""
    if rid.endswith('.json'):
        s = json.load(open(rid)); s.setdefault('name', s['id']); s.setdefault('themes', {}); s.setdefault('dungeons', {}); return s
    r = subprocess.run(['node', os.path.join(TOOLS, 'region_spec.mjs'), rid] + ([] if DRY else ['--write']), capture_output=True, text=True, cwd=REPO)
    if r.returncode: sys.exit(r.stderr)
    return json.loads(r.stdout)


def expand_forms(chars):
    """art.chars.<本体>.forms.<形态> → 独立角色 <本体>_<形态>（第二套精灵），没写的字段沿用本体"""
    out = {}; FORMS.clear()
    for n, d in chars.items():
        out[n] = {k: v for k, v in d.items() if k != 'forms'}
        for f, fd in (d.get('forms') or {}).items():
            fn = f'{n}_{f}'
            if fn in chars: sys.exit(f'形态 {fn} 和 art.chars 里已有的角色重名')
            out[fn] = {**{k: d[k] for k in FORM_KEEP if k in d}, **fd}; FORMS[fn] = (n, f)
    return out


def setup(spec):
    """把 spec 灌进 sky_art 的全局表（M / BG / FLOOR_W / HOVER / SRC），后面直接用 sky_art 的函数。"""
    A.PAR, A.BACKOFF = int(os.environ.get("PAR", 2)), 90
    A.SRC = os.path.join(A.MAIN, 'src', 'regions', spec['id'])
    if not DRY: os.makedirs(A.SRC, exist_ok=True)
    A.M = {}
    chars = expand_forms(spec['art']['chars'])
    for n, d in chars.items():
        m = dict(d)
        if isinstance(m.get('cycle'), str): m['cycle'] = CYCLES[m['cycle']]
        A.M[n] = m
    A.HOVER = {n: d['hover'] for n, d in chars.items() if d.get('hover')}
    A.BG = {t: tuple(d['bg']) for t, d in spec['themes'].items() if d.get('bg')}
    A.FLOOR_W = {t: d.get('floorW', 1700) for t, d in spec['themes'].items()}
    A.EDGE_HOLES = {t for t, d in spec['themes'].items() if d.get('edgeHoles')}   # 交界带里被包住的白底也去掉（栏杆 / 锁链 / 笼子）


def spr_guard(n, rid):
    """精灵目录名是全局的（art/final/spr/<名字>）：已存在且不是本区域切出来的就停下，避免覆盖别的角色（spec 里换个名字）"""
    j = os.path.join(A.HERE, 'final', 'spr', n, 'spr.json')
    if os.path.isdir(os.path.dirname(j)) and (not os.path.exists(j) or json.load(open(j)).get('region') != rid):
        sys.exit(f'精灵名 {n} 和已有的 art/final/spr/{n} 冲突（不是区域 {rid} 生成的），请在 spec 的 art.chars 里改名')


def st_cut(spec, only):
    for n in A.M:
        if not n.startswith(only): continue
        spr_guard(n, spec['id'])
        if DRY: print(f'[dry] 切帧 {n}: {[s for s in A.M[n].get("sheets", ("walk", "run", "act", "more"))]} → art/final/spr/{n}/'); continue
        A.cut(n)
        j = os.path.join(A.HERE, 'final', 'spr', n, 'spr.json'); meta = json.load(open(j)); meta['region'] = spec['id']; json.dump(meta, open(j, 'w'), indent=1)


def run_jobs(L):
    print(f'{len(L)} jobs, {A.PAR} parallel{" (dry)" if DRY else ""}', flush=True)
    if DRY:
        for out, prompt, size, model, refs in L:
            state = '已有，跳过' if os.path.exists(out) else '要生成'
            print(f'[dry] {state} {os.path.relpath(out, A.MAIN)}  {size} {model or "默认"}  参考图 {[os.path.relpath(r, A.MAIN) if r.startswith(A.MAIN) else r for r in refs] or "无"}\n       {prompt[:260]}{"…" if len(prompt) > 260 else ""}')
        return
    with ThreadPoolExecutor(A.PAR) as ex:
        for f in as_completed([ex.submit(A.gen, *j) for j in L]): print(f.result(), flush=True)


def st_refs(spec, only):
    import jobs
    L = []
    for n, d in A.M.items():
        if not n.startswith(only): continue
        pose = QUAD_POSE if d.get('cycle') is CYCLES['trot'] else QUAD_POSE.replace('all four legs', 'all of its legs') if d.get('cycle') is CYCLES['crawl'] else 'Strict side view profile facing RIGHT, the whole vehicle clearly visible.' if d.get('cycle') is CYCLES['roll'] else jobs.POSE
        if n in FORMS:   # 形态：以本体的参考图为底图，保持同一个角色
            base, f = FORMS[n]; bref = os.path.join(A.SRC, f'{base}_ref.png')
            L.append((os.path.join(A.SRC, f'{n}_ref.png'), f'Full-body character design image for a 2D side-scrolling beat-em-up game. {pose} The SAME character as the reference image (same identity, face, colors and cute chibi art style with thick outlines), now in its "{f}" form: {d["desc"]}{NOFX} {jobs.REF_TAIL}', '1024x1536', 'gpt-image-2.5-sunburst', (bref,) if os.path.exists(bref) else ()))
            continue
        L.append((os.path.join(A.SRC, f'{n}_ref.png'), f'Full-body character design image for a 2D side-scrolling beat-em-up game. {pose} {d["desc"]}{NOFX} {jobs.REF_TAIL}', '1024x1536', 'gpt-image-2.5-sunburst', ()))
    run_jobs(L)


def sig_ref(n):
    """招牌动作表的参考图：参考立绘 > act 动作表 > 已切好的站立帧（老领主没有区域原图时）"""
    for p in (os.path.join(A.SRC, f'{n}_ref.png'), os.path.join(A.SRC, 'sheets2', f'{n}_act.png'), os.path.join(A.HERE, 'final', 'spr', n, 'idle.webp')):
        if not os.path.exists(p): continue
        if p.endswith('.webp') and not DRY:   # 生图接口按 png 传：站立帧垫白底放大存一份
            im = Image.open(p).convert('RGBA'); k = max(1, 768 // max(im.size)); bg = Image.new('RGB', (im.width * k + 64, im.height * k + 64), (255, 255, 255))
            bg.paste(im.resize((im.width * k, im.height * k), Image.LANCZOS), (32, 32), im.resize((im.width * k, im.height * k), Image.LANCZOS)); p2 = os.path.join(A.SRC, f'{n}_idle_ref.png'); os.makedirs(A.SRC, exist_ok=True); bg.save(p2); return p2
        return p
    return None


def sig_prompt(d):
    a, b = d['sig'][0], d['sig'][1]
    rage = d.get('rage') or 'enraged roar: body reared up to full height, chest out, arms / claws spread wide, mouth wide open'
    phase = lambda m: [f'{m} - wind-up start (anticipation begins)', f'{m} - wind-up peak, clearly readable telegraph pose held before the strike', f'{m} - the strike / release at full extension', f'{m} - follow-through and recovery']
    items = '; '.join(f'({i + 1}) {p}' for i, p in enumerate(phase(a) + phase(b) + [rage]))
    return ('Using this exact chibi character (same design, same colors, same proportions and the same cute art style with thick outlines), draw a professional 2D game SPRITE ANIMATION SHEET of its two SIGNATURE MOVES: '
            '9 full-body frames of this SAME character at exactly the SAME scale as the reference, every frame in strict side view FACING RIGHT, arranged in a grid of 3 columns and 3 rows, '
            'with wide empty white gaps so that no frame touches or overlaps another; the feet of grounded frames in each row sit on the same baseline. '
            f'Frames in reading order (left to right, top to bottom): {items}. '
            'Each move must have a big, exaggerated, instantly recognizable silhouette that is clearly different from a plain weapon swing. '
            'Plain pure white background, no ground, no shadows, no text, no numbers, no motion lines outside the character.')


def st_sig(spec, only):
    """招牌动作表：art.chars.<名字>.sig 写了两招的角色，每个 1 张（3×3，sigA1-4 / sigB1-4 / rage）"""
    L = []
    for n, d in A.M.items():
        if not n.startswith(only) or not d.get('sig'): continue
        if len(d['sig']) < 2: print(f'WARN {n}: sig 要写两招（现在 {len(d["sig"])} 招），跳过'); continue
        ref = sig_ref(n)
        if not ref: print(f'WARN {n}: 没有参考图（{n}_ref.png / act 表 / 精灵站立帧都没有），跳过'); continue
        L.append((os.path.join(A.SRC, 'sheets2', f'{n}_sig.png'), sig_prompt(d) + NOFX, '2048x2048', 'gpt-image-2.5-sunburst', (ref,)))
    run_jobs(L)


def outline_im(im, col, px, al=0.8):
    """同 summon_outline.py：四周各扩 px，底下垫一圈纯色轮廓（已描边的精灵新加的帧也要描）"""
    from PIL import ImageFilter
    rgb = tuple(int(col[i:i + 2], 16) for i in (1, 3, 5))
    big = Image.new('RGBA', (im.width + px * 2, im.height + px * 2), (0, 0, 0, 0)); big.paste(im, (px, px))
    a = big.split()[3].point(lambda v: 255 if v > 90 else 0).filter(ImageFilter.MaxFilter(px * 2 + 1))
    ol = Image.new('RGBA', big.size, rgb + (0,)); ol.putalpha(a.point(lambda v: int(v * al)))
    return Image.alpha_composite(ol, big)


def st_sigcut(spec, only):
    """招牌动作表切帧：9 帧按阅读顺序命名 sigA1-4 / sigB1-4 / rage，加进 art/final/spr/<名字>/（其余帧不动）；
    比例：9 帧高度的中位数 = 已有 act / more 帧（atk1-4 cast1-2 low1-2 taunt）高度的中位数；锚点按脚底（同 sky_art.cut 的非走跑表）"""
    import statistics
    for n, d in A.M.items():
        if not n.startswith(only) or not d.get('sig'): continue
        path = os.path.join(A.SRC, 'sheets2', f'{n}_sig.png'); sd = os.path.join(A.HERE, 'final', 'spr', n); j = os.path.join(sd, 'spr.json')
        if not os.path.exists(j): print(f'WARN {n}: 还没有精灵（先跑 cut），跳过'); continue
        if not os.path.exists(path): print(f'  缺少 {n}_sig'); continue
        if DRY: print(f'[dry] 切招牌动作 {os.path.relpath(path, A.MAIN)} → art/final/spr/{n}/{{{",".join(SIG_NAMES)}}}.webp'); continue
        meta = json.load(open(j)); F = meta['frames']
        im, arr, lab, order = A.cut9(path, d.get('holes', True))
        rows_ok = [sum(1 for b in order if b['row'] == r) for r in range(3)]
        print(f'{n}_sig: {len(order)} frames rows={rows_ok}{"  <-- CHECK" if len(order) != 9 or rows_ok != [3, 3, 3] else ""}')
        pv = Image.new('RGB', im.size, (60, 64, 72)); pv.paste(im, (0, 0), im); dr = ImageDraw.Draw(pv)
        for i, b in enumerate(order): dr.rectangle([b['x0'], b['y0'], b['x1'], b['y1']], outline=(255, 220, 60), width=3); dr.text((b['x0'] + 4, b['y0'] + 4), f'{i} {SIG_NAMES[i] if i < 9 else "?"}', fill=(255, 60, 60))
        os.makedirs(os.path.join(A.SRC, 'cut'), exist_ok=True); pv.thumbnail((900, 900)); pv.save(os.path.join(A.SRC, 'cut', f'{n}_sig.png'))
        have = [F[x]['h'] for x in ('atk1', 'atk2', 'atk3', 'atk4', 'cast1', 'cast2', 'low1', 'low2', 'taunt') if x in F]
        if not have or not order: print(f'WARN {n}: 没有 act / more 帧可对比例，跳过'); continue
        k = statistics.median(have) / statistics.median([b['y1'] - b['y0'] for b in order])
        ol = meta.get('outline'); lift = A.HOVER.get(n, 0) * meta.get('res', 2)
        for b, fn in zip(order, SIG_NAMES):
            sub = arr[b['y0']:b['y1'], b['x0']:b['x1']].copy(); sub[..., 3] = np.where(np.isin(lab[b['y0']:b['y1'], b['x0']:b['x1']], b['ids']), sub[..., 3], 0)
            a = sub[..., 3] > 40; h = a.shape[0]; rows = np.where(a.any(1))[0]; bottom = rows.max() + 1
            xs = np.where(a[max(0, bottom - int(h * 0.12)):bottom])[1]; ax = float(np.median(xs)) if len(xs) else a.shape[1] / 2
            fr = Image.fromarray(sub, 'RGBA'); sm = fr.resize((max(1, round(fr.width * k)), max(1, round(fr.height * k))), Image.LANCZOS); px = 0
            if ol: px = ol['px']; sm = outline_im(sm, ol['col'], px)
            sm.save(os.path.join(sd, f'{fn}.webp'), 'WEBP', quality=76, method=6)
            F[fn] = {'w': sm.width, 'h': sm.height, 'ax': round(ax * k + px, 1), 'ay': round(bottom * k + px + lift, 1)}
        meta['sig'] = SIG_NAMES; json.dump(meta, open(j, 'w'), indent=1)
        print(f'  -> {n}: +{min(9, len(order))} 招牌帧（比例 ×{k:.3f}{"，已描边" if ol else ""}）')


def st_bg(spec, only, phase='bg', first=False):
    import jobs
    L = []
    for t, d in A.BG.items():
        if not t.startswith(only): continue
        jobs.BG[t] = d
        b = os.path.join(A.SRC, 'bg', t)
        if phase == 'bg':
            L.append((b + '_far.png', jobs.far_prompt(t) + NOFX, '3840x2160', None, ()))
            if not first: L.append((b + '_floor.png', jobs.floor_prompt(t) + NOFX, '3840x2160', None, ()))
        else: L.append((b + '_edge.png', jobs.edge_prompt(t) + NOFX, '3840x2160', None, (b + '_far.png',)))
        if first: break
    run_jobs(L)


def st_sheets(spec, only):
    L = []
    for n, d in A.M.items():
        if not n.startswith(only): continue
        for sh in d.get('sheets', ('walk', 'run', 'act', 'more')):
            out, prompt, refs = A.sheet_job(n, sh); L.append((out, prompt + NOFX, '2048x2048', 'gpt-image-2.5-sunburst', refs))
    run_jobs(L)


def st_norm(spec, only):
    import summon_scale
    for n in A.M:
        if n.startswith(only) and os.path.isdir(os.path.join(A.HERE, 'final', 'spr', n)): summon_scale.check(n, not DRY, 0.08)
    setup(spec)   # summon_scale 会 import summon_art，它会改掉 sky_art 的全局表（SRC / M / PAR），这里重新灌回来


def st_outline(spec, only):
    for n, d in A.M.items():
        if not n.startswith(only) or not d.get('outline'): continue
        j = os.path.join(A.HERE, 'final', 'spr', n, 'spr.json')
        if not os.path.exists(j): print(f'  {n} 还没有精灵，跳过描边'); continue
        meta = json.load(open(j))
        if meta.get('outline'): print('已描边', n); continue
        if DRY: print(f'[dry] 描边 {n} {d["outline"]}'); continue
        subprocess.run(['python3', os.path.join(TOOLS, 'summon_outline.py'), n, '--col', d['outline'], '--px', '3', '--alpha', '0.8'])


def st_world(spec, only):
    import jobs
    wsrc = os.path.join(A.MAIN, 'src', 'world'); L = []
    for n, d in spec.get('npcs', {}).items():
        if d.get('look') and ('npc_' + n).startswith(only or 'npc_'):
            L.append((os.path.join(wsrc, f'npc_{n}.png'), f'Full-body NPC character illustration for a 2D side-scrolling fantasy RPG town. {d["look"]}.{NOFX} {jobs.NPC_TAIL2}', '1024x1536', 'gpt-image-2.5-sunburst', ()))
    for g, d in spec['art'].get('gates', {}).items():
        if ('g_' + g).startswith(only or 'g_'): L.append((os.path.join(wsrc, f'g_{g}.png'), f'{d}.{NOFX} {jobs.GATE}', '1536x1024', None, ()))
    for n, d in spec['art'].get('props', {}).items():   # 领主房摆设（bossProps 里写 art: 'world/p_xxx'）
        if n.startswith(only or 'p_'): L.append((os.path.join(wsrc, f'{n}.png'), f'A single game prop for a 2D side-scrolling fantasy RPG: {d}.{NOFX} {jobs.STYLE}. Seen straight from the side / front, the whole object fully visible and centered with wide empty margins, no ground, no shadow, no characters, no text, plain pure white background.', '1024x1536', None, ()))
    run_jobs(L)
    if DRY: return
    names = [os.path.basename(j[0])[:-4] for j in L if os.path.exists(j[0])]
    if names: subprocess.run(['python3', os.path.join(TOOLS, 'worldprep.py'), *names], env={**os.environ, 'ART_SRC_ROOT': A.MAIN})


def icon_items(spec):
    I = spec.get('items', {}); L = [(e['key'], e['look']) for e in I.get('epics', []) if e.get('look')]
    for s in I.get('sets', []): L += [(p['key'], p['look']) for p in s['pieces'] if p.get('look')]
    L += [(q['key'], q['look']) for q in I.get('quest', [])]
    return L


def st_icons(spec, only):
    import gear_icons as G
    G.SRC = os.path.join(A.SRC, 'icons')
    icon = os.path.join(A.HERE, 'final', 'icon')
    have = lambda k: os.path.exists(os.path.join(icon, (k if k.startswith('q_') else f'item_{k}') + '.webp'))
    items = [x for x in icon_items(spec) if not have(x[0])]; sheets = {}   # 只出还没有图标的（后来加的史诗 / 深渊专属另起一张表，不打乱已有的表）
    if DRY: print(f'[dry] 图标 {len(items)} 个要出：{[k for k, _ in items]}'); return
    for i in range(0, len(items), 6):
        chunk = items[i:i + 6]; chunk += [('gear_spare', 'a small plain round glass potion bottle with a violet cork')] * (6 - len(chunk))
        sheets[f'{spec["id"]}_icons_{chunk[0][0]}'] = chunk
    G.SHEETS.update(sheets)
    G.cmd_gen(list(sheets))
    for n in sheets:
        p = os.path.join(G.SRC, n + '.png')
        if os.path.exists(p):   # 生成的表偶尔带一圈细边框，切图时会被算进图标的包围盒（图标缩成一小点）：先把边缘 10px 刷白
            im = Image.open(p).convert('RGB'); d = ImageDraw.Draw(im); W, H = im.size
            for b in ((0, 0, W, 10), (0, H - 10, W, H), (0, 0, 10, H), (W - 10, 0, W, H)): d.rectangle(b, fill=(255, 255, 255))
            im.save(p)
        G.cut_sheet(n)
    for k, _ in items:   # 任务道具的图标名是 q_*（不带 item_ 前缀）
        if k.startswith('q_') and os.path.exists(os.path.join(icon, f'item_{k}.webp')): os.replace(os.path.join(icon, f'item_{k}.webp'), os.path.join(icon, f'{k}.webp'))


def font(sz):
    for f in ('/System/Library/Fonts/PingFang.ttc', '/System/Library/Fonts/STHeiti Medium.ttc', '/Library/Fonts/Arial Unicode.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, sz)
    return ImageFont.load_default()


def bad_colors(im):
    """纯绿（色相 105~135°）/ 品红（285~315°）且高饱和高亮度的像素占比"""
    a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255; rgb, al = a[..., :3], a[..., 3] > 0.5
    mx, mn = rgb.max(-1), rgb.min(-1); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]; d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    hot = al & (s > 0.8) & (mx > 0.65); n = max(1, al.sum())
    return float((hot & (h > 105) & (h < 135)).sum() / n), float((hot & (h > 285) & (h < 315)).sum() / n)


def st_review1(spec, only):
    """第一次审图：参考立绘（缩到同一高度）+ 第一个主题的远景"""
    refs = [(n, os.path.join(A.SRC, f'{n}_ref.png')) for n in A.M if os.path.exists(os.path.join(A.SRC, f'{n}_ref.png'))]
    H = 420; tiles = []
    for n, p in refs:
        im = Image.open(p).convert('RGB'); im = im.resize((round(im.width * H / im.height), H), Image.LANCZOS); tiles.append((n, im))
    per = 5; rows = [tiles[i:i + per] for i in range(0, len(tiles), per)]
    W = max(sum(t.width for _, t in r) + 20 * (len(r) + 1) for r in rows) if rows else 800
    far = [p for p in (os.path.join(A.SRC, 'bg', f'{t}_far.png') for t in A.BG) if os.path.exists(p)]
    bgim = Image.open(far[0]).convert('RGB') if far else None
    bh = round(bgim.height * W / bgim.width) if bgim else 0
    sheet = Image.new('RGB', (W, 40 + len(rows) * (H + 50) + bh + 20), (40, 36, 48)); dr = ImageDraw.Draw(sheet); f = font(26)
    dr.text((20, 6), f'{spec["name"]} · 参考立绘 + 背景样例', fill=(255, 230, 160), font=f)
    y = 40
    for r in rows:
        x = 20
        for n, t in r: sheet.paste(t, (x, y)); dr.text((x + 4, y + H + 6), f'{n}  h={A.M[n]["h"]}', fill=(230, 230, 240), font=font(22)); x += t.width + 20
        y += H + 50
    if bgim: sheet.paste(bgim.resize((W, bh), Image.LANCZOS), (0, y))
    out = os.path.join(A.SRC, 'review_refs.png'); sheet.save(out); print('->', out)


def st_review(spec, only):
    """最终审图：每个怪物 / 领主的 站立 / 走 / 攻击 / 施法 帧按游戏比例（1 世界单位 = 1.6 像素）摆在它所在地下城的地面上；
    下面是每个主题的背景合成、NPC、门、图标；超标的纯绿 / 品红像素标红。"""
    K = 1.6; out_w = 2200; f = font(20); rows = []; warns = []
    spr = os.path.join(A.HERE, 'final', 'spr'); bgd = os.path.join(A.HERE, 'final', 'bg')
    theme_of = {}
    for did, D in spec['dungeons'].items():
        for k, _ in D['mobs']: theme_of.setdefault(k, D['theme'])
        theme_of.setdefault(D['boss'], D['theme']); theme_of.setdefault(D.get('elite'), D['theme'])
    mons = [(k, M, False) for k, M in spec.get('monsters', {}).items()] + [(k, M, True) for k, M in spec.get('bosses', {}).items()]
    for fn, (base, fm) in FORMS.items():   # 形态精灵：摆在本体领主后面，体型按形态的 scale（没写用本体的）
        owner = next(((k, M) for k, M in spec.get('bosses', {}).items() if M.get('art') == base or (isinstance(M.get('art'), list) and M['art'][0] == base)), None)
        if owner: theme_of.setdefault(fn, theme_of.get(owner[0]))
        mons.append((fn, {'art': fn, 'name': f'{owner[1]["name"] if owner else base} · {fm}', 'scale': A.M[fn].get('scale', owner[1].get('scale', 1.15) if owner else 1.15), 'size': [0, 0, A.M[fn].get('h', 0)]}, True))
    for k, M, boss in mons:
        if 'art' not in M: continue   # 手画模型（没有逐帧精灵）的怪不进总审图
        art = M['art'] if isinstance(M['art'], str) else M['art'][0]; tint = {} if isinstance(M['art'], str) else (M['art'][1] if len(M['art']) > 1 else {})
        d = os.path.join(spr, art)
        if not os.path.exists(os.path.join(d, 'spr.json')): warns.append(f'{k}: 没有精灵 {art}'); continue
        meta = json.load(open(os.path.join(d, 'spr.json'))); res = meta.get('res', 2); scale = M.get('scale', 1.15 if boss else 1)
        sig = [n for n in ('sigA2', 'sigA3', 'sigB2', 'sigB3', 'rage') if n in meta['frames']]
        frames = [n for n in (('idle', 'atk3', 'cast2') if sig else ('idle', 'walk3', 'atk3', 'cast2', 'hit2', 'down')) if n in meta['frames']] + sig
        th = theme_of.get(k, 'siroCoffin'); floor = os.path.join(bgd, f'{th}_floor.webp')
        H = round(260 * K * (1.25 if boss else 1)); row = Image.new('RGB', (out_w, H), (30, 26, 36))
        if os.path.exists(floor): fl = Image.open(floor).convert('RGB'); row.paste(fl.resize((out_w, round(fl.height * out_w / fl.width))).crop((0, 0, out_w, H)), (0, round(H * 0.55)))
        dr = ImageDraw.Draw(row); x = 240
        g, m = 0.0, 0.0
        for n in frames:
            im = Image.open(os.path.join(d, n + '.webp')).convert('RGBA'); F = meta['frames'][n]
            if tint: im = hue_tint(im, tint)
            s = K * scale / res; im2 = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
            base_y = round(H * 0.8); row.paste(im2, (x, base_y - round(F['ay'] * s)), im2); x += im2.width + 30
            gg, mm = bad_colors(im); g, m = max(g, gg), max(m, mm)
        label = f'{M["name"]} ({k}) {"领主" if boss else M.get("tier", "")} h={M.get("size", [0, 0, 0])[2]}×{scale}'
        dr.text((10, 10), label, fill=(255, 230, 160) if boss else (230, 230, 240), font=f)
        if g > 0.004 or m > 0.004: dr.text((10, 40), f'纯绿 {g:.1%} 品红 {m:.1%}', fill=(255, 80, 80), font=f); warns.append(f'{k}: 纯绿 {g:.1%} 品红 {m:.1%}')
        # 玩家身高参照线（约 115 世界单位）
        dr.line([(200, round(H * 0.8)), (200, round(H * 0.8 - 115 * K))], fill=(120, 200, 255), width=3); dr.text((150, round(H * 0.8 - 115 * K) - 24), '玩家', fill=(120, 200, 255), font=f)
        rows.append(row)
    for t in spec['themes']:
        p = [os.path.join(bgd, f'{t}_{k}.webp') for k in ('far', 'floor', 'edge')]
        if not os.path.exists(p[0]): warns.append(f'{t}: 没有背景'); continue
        far = Image.open(p[0]).convert('RGB'); row = Image.new('RGB', (out_w, 420), (0, 0, 0)); row.paste(far.resize((out_w, round(far.height * out_w / far.width))).crop((0, 0, out_w, 300)), (0, 0))
        if os.path.exists(p[1]): fl = Image.open(p[1]).convert('RGB'); row.paste(fl.resize((out_w, round(fl.height * out_w / fl.width))).crop((0, 0, out_w, 140)), (0, 280))
        if os.path.exists(p[2]): e = Image.open(p[2]).convert('RGBA'); e = e.resize((out_w, round(e.height * out_w / e.width))); row.paste(e, (0, 300 - e.height // 2), e)
        ImageDraw.Draw(row).text((10, 10), f'背景 {t}', fill=(255, 255, 255), font=f); rows.append(row)
    extras = [os.path.join(A.HERE, 'final', 'world', f'npc_{n}.webp') for n in spec.get('npcs', {})] + [os.path.join(A.HERE, 'final', 'world', f'g_{g}.webp') for g in spec['art'].get('gates', {})]
    icons = [os.path.join(A.HERE, 'final', 'icon', (k if k.startswith('q_') else f'item_{k}') + '.webp') for k, _ in icon_items(spec)]
    row = Image.new('RGB', (out_w, 300), (44, 40, 52)); x = 10
    for p in extras + icons:   # NPC / 门 / 图标（图标缩到 96）
        if not os.path.exists(p): warns.append(f'缺少 {os.path.basename(p)}'); continue
        im = Image.open(p).convert('RGBA'); h = 280 if 'world' in p else 96; im = im.resize((max(1, round(im.width * h / im.height)), h)); row.paste(im, (x, 10 if h > 200 else 90), im); x += im.width + (16 if 'world' in p else 8)
    rows.append(row)
    sheet = Image.new('RGB', (out_w, sum(r.height + 8 for r in rows) + 60), (20, 18, 24)); dr = ImageDraw.Draw(sheet)
    dr.text((10, 14), f'{spec["name"]} · 游戏比例总审图（1 单位 = {K} 像素；蓝线 = 玩家身高）', fill=(255, 230, 160), font=font(28)); y = 60
    for r in rows: sheet.paste(r, (0, y)); y += r.height + 8
    out = os.path.join(A.SRC, 'review_final.png'); sheet.save(out); print('->', out)
    for w in warns: print('WARN', w)


def hue_tint(im, t):
    """近似 MON_ART 的染色（色相 hue°、饱和度 sat、亮度 bright），只用于审图"""
    a = np.asarray(im).astype(np.float32) / 255; rgb = a[..., :3]
    import colorsys as cs
    hsv = np.vectorize(cs.rgb_to_hsv, otypes=[np.float32, np.float32, np.float32])(rgb[..., 0], rgb[..., 1], rgb[..., 2])
    sel = np.ones_like(hsv[0], bool) if 'only' not in t else (hsv[0] * 360 >= t['only'][0]) & (hsv[0] * 360 <= t['only'][1])
    h = np.where(sel, (hsv[0] + t.get('hue', 0) / 360) % 1, hsv[0]); s = np.where(sel, np.clip(hsv[1] * t.get('sat', 1), 0, 1), hsv[1]); v = np.where(sel, np.clip(hsv[2] * t.get('bright', 1), 0, 1), hsv[2])
    r, g, b = np.vectorize(cs.hsv_to_rgb, otypes=[np.float32, np.float32, np.float32])(h, s, v)
    return Image.fromarray((np.dstack([r, g, b, a[..., 3]]) * 255).astype(np.uint8), 'RGBA')


def dry_skip(name):
    return lambda s, o: print(f'[dry] 跳过 {name}（只读已有文件、写审图 / 背景，--dry 时不跑）')


STAGES = {
    'refs': st_refs, 'bg': st_bg, 'review1': st_review1, 'sheets': st_sheets, 'sig': st_sig, 'cut': st_cut,
    'norm': st_norm, 'sigcut': st_sigcut, 'outline': st_outline, 'edge': lambda s, o: st_bg(s, o, 'edge'), 'bgcut': lambda s, o: [A.bgcut(t) for t in A.BG if t.startswith(o)],
    'world': st_world, 'icons': st_icons, 'review': st_review,
}
ORDER = ['refs', 'bg', 'review1', 'sheets', 'sig', 'cut', 'norm', 'sigcut', 'outline', 'edge', 'bgcut', 'world', 'icons', 'review']

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('id'); ap.add_argument('stage', nargs='?', default='all'); ap.add_argument('--only', default='')
    ap.add_argument('--sample', action='store_true', help='bg 阶段只出第一个主题的远景（给第一次审图用）')
    ap.add_argument('--dry', action='store_true', help='只打印要生成 / 要切的东西，不生图、不写文件')
    a = ap.parse_args(); DRY = a.dry
    if DRY: STAGES.update({k: dry_skip(k) for k in ('review1', 'review', 'bgcut')})
    spec = load_spec(a.id); setup(spec)
    for st in (ORDER if a.stage == 'all' else a.stage.split(',')):
        print(f'== {st}', flush=True); t = time.time()
        if st == 'bg' and a.sample: st_bg(spec, a.only, 'bg', first=True)
        else: STAGES[st](spec, a.only)
        print(f'== {st} done {time.time() - t:.0f}s', flush=True)
