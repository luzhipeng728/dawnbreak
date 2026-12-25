#!/usr/bin/env python3
"""把代码里用几何图形凑出来的物件 / 特效换成细致的素材（2026-12-25）：gen 出图 → cut 切图去底，输出 art/final/world/o_*.webp（房间物件、机关）和 art/final/fx/*.webp（技能道具、特效）。用法见 main()"""
import os, sys, subprocess, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy import ndimage as nd
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))
from fxprep import glow_to_rgba, fit
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = os.environ.get('ART_MAIN') or ROOT
SRC, FINAL = os.path.join(MAIN, 'src', 'detail'), os.path.join(ROOT, 'final')
GI = os.path.expanduser('~/.claude/skills/gpt-image/scripts/gpt_image.py')
MODEL = 'gpt-image-2.6-sunburst'

LOOK = ('in the exact art style of the reference image (use the reference ONLY for its style: a chibi fantasy action RPG, thick clean dark outlines, rich painted shading, '
        'visible material texture, crisp highlights and rim light, highly detailed game asset; do NOT copy its objects)')
SOLID = ('A game asset sheet of {n} separate objects arranged in a strict grid of {c} columns and {r} rows on a plain pure white background, one object centered in each cell with generous white gaps, no object touching another or the cell edge, ' + LOOK +
         '. Every object is richly detailed and three-dimensional, never flat or geometric, side-scroller front view, standing on its base, no ground, no cast shadow, no glow spilling onto the background. '
         'Reading order left to right, top to bottom: {items}. No text, no numbers, no labels, no grid lines.')
GLOW = ('A visual effects texture sheet of {n} separate effects arranged in a strict grid of {c} columns and {r} rows on a pure solid black background (#000000), one effect centered in each cell with generous black gaps, nothing touching the cell edge. '
        'High-quality hand-painted 2D anime action game VFX like Dungeon Fighter Online: brilliant white-hot cores, layered colored energy, wisps, sparks and tapering ends, never flat vector shapes. '
        'Reading order left to right, top to bottom: {items}. No text, no numbers, no labels, no grid lines, no characters.')
DECAL = ('A game asset sheet of {n} separate ground decals and splashes arranged in a strict grid of {c} columns and {r} rows on a plain pure white background, one centered in each cell with generous white gaps, nothing touching the cell edge. '
         'Hand-painted 2D action RPG style with rich texture, irregular natural edges and depth, never a flat ellipse. Reading order left to right, top to bottom: {items}. No text, no labels, no grid lines, no cast shadow.')
SCENE = ('A full-bleed 2D side-scrolling action game background painting, chibi fantasy RPG like Dungeon Fighter Online, richly detailed, dramatic lighting, painterly, no characters in front, no text, no UI: {items}')

# 表名: (类型, 列, 行, [(素材名, 描述, 最长边像素)…])。素材名 o_ 开头的进 art/final/world，scn_ 开头的进 art/final/cutin，其余进 art/final/fx；None = 这一格不用
SHEETS = {
  'cross': ('one', 1, 1, [('pi_cross', 'one giant ornate holy war cross weapon taller than a man, planted upright in the ground: heavy forged steel latin cross with bevelled edges, engraved scripture grooves, riveted gold bands at the arm joints, a large glowing sapphire set in a gold sunburst at the crossing, a sharp gold-capped spear point on top, worn scratches and polished highlights, its foot driven into a mound of broken cobblestones and rubble', 420)]),
  'props1': ('solid', 3, 3, [
    ('lance', 'an ornate golden dragon war lance lying horizontally, spear tip pointing right, long gold shaft, engraved dragon-head socket, white steel blade', 420),
    ('holyhammer', 'a gigantic golden holy warhammer standing with its handle down and its huge engraved block head up, white-gold metal, cross relief, blue gems', 320),
    (None, 'a small airplane', 0),   # 重画了，见 props3
    ('missile', 'a red and white cartoon warhead missile standing vertically with its nose pointing straight DOWN and its tail fins and exhaust nozzle on top, painted warning stripes, rivets', 220),
    ('qmissile', 'a heavy green military missile standing vertically with its nose pointing straight DOWN, tail fins on top, glowing cyan quantum core windows in the middle', 220),
    ('hook', 'a big forged iron grappling hook lying horizontally with its shaft ring at the left and its sharp curved hook at the right, dark steel, scratches, leather wrap', 200),
    ('nailbat', 'a brutal wooden baseball bat studded with iron nails and barbed wire, standing vertically with the handle at the bottom', 300),
    (None, 'a red barrel', 0),
    ('poisonmine', 'a round spiked iron land mine leaking glowing purple-green poison, a red blinking lamp on top', 140)]),
  'props3': ('solid', 2, 1, [
    ('bomber', 'a stubby fantasy steampunk cargo bomber airplane seen exactly from the side flying to the right, riveted dark grey metal panels with orange stripes, propeller engines, open bomb bay, cockpit glass, absolutely no insignia, no stars, no roundels, no markings', 360),
    ('tntbarrel', 'a red wooden gunpowder barrel with iron hoops, a burning rope fuse and a plain yellow plate with one black flame drop, scorch marks', 180)]),
  'props2': ('solid', 3, 3, [
    ('talisman', 'a taoist yellow paper talisman strip with red brush-stroke seal patterns (abstract strokes, no readable writing), slightly curled edges', 130),
    ('ropenet', 'a round throwing net spread open, thick knotted rope mesh with small lead weights around the rim, seen from the front', 260),
    ('chainblade', 'a crimson steel dagger-shaped chain dart lying horizontally, blade pointing right, ring at the left end, engraved', 170),
    ('chainlink', 'a straight horizontal length of heavy iron chain with exactly eight identical oval links, seen from the side, evenly spaced, cut cleanly at both ends', 420),
    ('eyeball', 'one evil floating demon eye with a slit pupil, veins, dark fleshy eyelids and tiny tentacles', 130),
    ('skullbomb', 'a bone-white skull shaped bomb with a burning fuse on top and glowing eye sockets', 150),
    ('darkbomb', 'a round black iron bomb covered in glowing violet runes and dark smoke curls, burning purple fuse', 150),
    ('trapspikes', 'a cluster of five tall jagged stone spikes bursting out of the ground, layered brown rock, cracks, chips and dust at the base', 340),
    ('icespikes', 'a cluster of five tall jagged translucent ice spikes bursting out of the ground, frost and shards at the base', 340)]),
  'room1': ('solid', 3, 3, [
    ('o_gate', 'a massive sealed double door of dark violet carved stone in an arched frame, demon relief, heavy iron bands, a glowing golden seal in the middle', 300),
    ('o_cage', 'a heavy rusted iron prison cage with thick bars, riveted frame, chains and a big brass padlock', 260),
    ('o_barricade', 'a barricade of stacked wooden barrels, sharpened logs, sandbags and rope', 240),
    ('o_bpillar', 'a tall square bronze pillar with rivets, ancient gear reliefs and a round glowing amber emblem in the middle', 280),
    ('o_core', 'a large cracked cyan energy crystal floating in a metal claw mount on a round stepped stone and brass pedestal', 260),
    ('o_generator', 'a steampunk copper power generator with a big flywheel, riveted boiler with a glowing orange coil window, chimney and pressure gauges', 260),
    ('o_breaker', 'an orange industrial electrical switch cabinet with a door, green lamp, dials, thick cables and a lightning warning plate', 240),
    ('o_valve', 'a big red iron valve wheel mounted on a thick brass pipe stand with bolts and a pressure gauge', 240),
    ('o_lever', 'a floor-mounted heavy metal switch lever with a brass ball handle leaning left, yellow-black striped base, bolts', 200)]),
  'room2': ('solid', 3, 3, [
    ('o_rod', 'a tall copper lightning rod tower with stacked white ceramic insulator discs and a coil on top', 280),
    ('o_cable_r', 'a thick black broken power cable hanging straight down from the top, frayed copper wires and a red plug at the lower end with small sparks', 320),
    ('o_cable_b', 'a thick black broken power cable hanging straight down from the top, frayed copper wires and a blue plug at the lower end with small sparks', 320),
    ('o_lavaroot', 'a black tentacle-like root with glowing molten lava cracks rising from a hole of charred rock', 260),
    ('o_crystal', 'a tall cluster of faceted violet magic crystals growing out of dark rock, inner glow, sharp facets', 260),
    ('o_icecrystal', 'a tall cluster of faceted pale-blue ice crystals growing out of frosty rock, inner glow', 260),
    ('o_heart', 'a large beating demon heart of dark crimson flesh with veins, arteries and glowing cracks', 220),
    ('o_iceheart', 'a large heart of blue glacial ice with frozen veins, frost mist and glowing cracks', 220),
    ('o_coffin', 'an upright old wooden coffin with iron corners, a carved cross on the lid, cobwebs, slightly open with darkness inside', 260)]),
  'room3': ('solid', 3, 3, [
    ('o_wall', 'a chest-high barricade of rough grey stone blocks with moss, chipped corners and broken edges', 260),
    ('o_iceblock', 'a chest-high wall of stacked translucent blue ice blocks with frost and snow on top', 260),
    ('o_boulder', 'a pile of big tan desert boulders with cracks and small pebbles', 260),
    ('o_icecart', 'an old iron mine cart full of jagged ice chunks, frosted wheels', 240),
    ('o_iceegg', 'a big frost dragon egg with scaly pale-blue shell and glowing cracks, resting in a nest of ice shards', 220),
    ('o_confuse', 'a giant hypnotic purple flower with spiral-patterned petals, a glowing yellow center, thorny vines and pollen', 220),
    ('o_totem', 'a tall tribal totem pole of three stacked carved monster faces, dark wood painted violet, horns, feathers and glowing eyes', 300),
    ('o_totem_ice', 'a tall tribal totem pole of three stacked carved monster faces made of blue ice and bone, icicles, glowing eyes', 300),
    ('o_totem_croc', 'a tall tribal totem pole of stacked carved crocodile heads, green stone and wood, teeth, moss, glowing eyes', 300)]),
  'room4': ('solid', 3, 3, [
    ('o_totem_red', 'a tall tribal war totem pole of stacked carved demon faces painted red, flames, bone ornaments, glowing eyes', 300),
    ('o_totem_blue', 'a tall tribal totem pole of stacked carved spirit faces painted blue, water patterns, shells and beads, glowing eyes', 300),
    ('o_bonfire', 'a big crackling campfire of crossed logs with bones and stones around it, bright flames', 220),
    ('o_brazier', 'a tall ornate stone brazier bowl on a carved pillar, coals inside, unlit', 240),
    ('o_rubble', 'a low heap of broken masonry, cracked pillar pieces, bricks and dust', 220),
    ('o_obelisk', 'a tall weathered sandstone grave pillar with carved symbols, cracks and a skull at the base', 260),
    ('o_dummy', 'a straw training dummy on a wooden pole with rope bindings, a sack head with stitched face and a torn dark cloak', 240),
    ('o_effigy', 'a sinister cult effigy: a straw figure on a wooden cross pole wearing a white ritual robe, a bone mask and candles', 240),
    ('o_riftcaster', 'an arcane rift device: a carved purple stone altar with a floating glowing white orb held by two curved horns, runes', 220)]),
  'room5': ('solid', 3, 3, [
    ('o_gasbot', 'a squat rusty green barrel robot leaking toxic gas, one lamp eye, hoses, small tracked wheels', 200),
    ('o_firebarrel', 'an orange magical fire barrel bound with iron hoops, glowing hot cracks and small flames at the top', 200),
    ('o_hellcage', 'a round iron hell-hound cage with thick curved bars, chains, spikes and a red glow inside', 240),
    ('o_searcheye', 'a giant floating mechanical guardian eye, one big glowing amber iris in an armored metal shell with rivets, facing left', 240),
    ('o_bullshield', 'a tall curved steel tower shield seen from the side, bull head crest, scratches, blue enamel edge', 260),
    ('o_door', 'a stone archway dungeon door seen from the front, narrow and tall, old bricks, two torches, wooden door with iron bars, closed', 300),
    ('o_door_boss', 'an ominous boss dungeon door, narrow and tall archway of black stone with a horned skull on top, red glowing cracks, iron spiked door, closed', 300),
    ('o_doorway', 'the same stone archway dungeon door standing wide open, narrow and tall, old bricks, two torches, dark blue passage behind', 300),
    ('o_doorway_boss', 'an ominous open boss dungeon doorway, narrow and tall archway of black stone with a horned skull on top, burning red portal light inside', 300)]),
  'room6': ('solid', 3, 3, [
    ('tentacle', 'a thick purple octopus tentacle lying horizontally in an S curve, tip pointing right, wet skin, pink suckers underneath', 420),
    ('kite', 'an arcane purple seal lamp: a floating faceted dark orb caged in silver rings', 160),
    ('gauge', 'an antique brass and glass frost thermometer dial with a round face, needle, icy blue tube and bulb, no numbers', 260),
    ('coin', 'one shiny thick gold coin with an embossed crown, slightly tilted', 90),
    ('battery', 'a chunky steel power battery cell with copper terminal and glowing cyan window', 100),
    ('magnet_p', 'a round red glowing metal medallion with a raised plus-shaped emblem, brass rim', 100),
    ('magnet_n', 'a round blue glowing metal medallion with a raised minus-bar emblem, brass rim', 100),
    ('manhole', 'a round open mine hatch seen at a low angle from the front, orange molten light inside, metal rim with bolts', 200),
    ('goldcage', 'an ornate golden bird cage for a person, tall thin gold bars, domed top, engraved base', 320)]),
  'status': ('solid', 3, 3, [
    ('st_freeze', 'a tall upright block of clear translucent blue ice, jagged top, frost and snow at the base, empty inside (nothing frozen in it)', 300),
    ('st_root', 'thick thorny brown-green vines and roots growing out of the ground and twisting upward around an empty space, leaves and thorns', 220),
    ('st_silence', 'a small icon: a golden speech bubble with crossed purple chains and a padlock over it', 90),
    ('st_taunt', 'a small icon: a fierce red angry flame mark shaped like a bold exclamation, cartoon anger symbol', 90),
    ('st_confuse', 'a small icon: a swirling pink and violet hypnotic spiral with two tiny stars', 90),
    ('st_sleep', 'a small icon: a pale-blue crescent moon with a dreamy bubble and tiny stars', 90),
    ('st_curse', 'a small icon: a purple ghostly skull with dark flames', 90),
    ('st_slow', 'a small icon: a blue frosted chain ankle shackle with an iron ball', 90),
    ('st_poison', 'a small icon: a cluster of three glossy toxic green bubbles with a tiny skull shaped highlight', 90)]),
  'glow1': ('glow', 3, 3, [
    ('bolt1', 'a horizontal jagged lightning bolt running the full width of the cell from left to right, yellow-white with small forks', 512),
    ('bolt2', 'a different horizontal jagged lightning bolt running from left to right, yellow-white, thinner with many branches', 512),
    ('bolt3', 'a third horizontal lightning arc running from left to right, yellow-white, wavy with two intertwined strands', 512),
    ('hitring', 'a circular impact shockwave ring seen from the front, thin bright rim with torn wisps, empty center, pale gold', 320),
    ('groundring', 'a circular ground shockwave seen straight from above, bright inner edge, dust and energy streaks radiating outward, empty center, pale gold', 448),
    ('reticle', 'a circular sci-fi lock-on targeting reticle seen from the front, thin double ring with four chevrons and small tick marks, cyan', 256),
    ('dome', 'a translucent spherical energy barrier bubble, brighter rim, swirling patterns and highlights, cyan', 320),
    ('orbit', 'three crossing elliptical magic orbit rings with small bright comets on them, blue', 256),
    ('eclipse', 'a black sun total eclipse: a perfectly black round disc with a violent violet corona of flares around it', 448)]),
  'glow2': ('glow', 3, 3, [
    ('cutline', 'one long thin razor-sharp horizontal slash flash, white core tapering to needle points at both ends with a faint cyan edge glow and tiny sparks', 512),
    ('arc', 'one elegant crescent sword slash trail opening to the left like a closing parenthesis, thin sharp white outer edge on the right side, painterly streaks and motion texture fading inward, tapering to points at top and bottom, cyan', 512),
    ('beam', 'a thick horizontal energy beam running the full width of the cell from left to right, white core, turbulent cyan plasma edges, constant thickness', 512),
    ('roar', 'three concentric curved sonic roar waves travelling to the right, like closing parentheses growing larger, torn golden energy', 320),
    ('spikesburst', 'an explosive star-shaped impact burst of many uneven sharp light spikes radiating from an empty center, golden white', 320),
    ('embers', 'a small cluster of flying sparks and embers with motion streaks, moving to the right, orange', 256),
    ('soulfire', 'a wisp of violet ghost fire with a bright core', 192),
    ('portalring', 'an oval dark-energy portal seen from the front, black center, swirling purple rim with lightning', 384),
    ('scythelight', 'a long curved violet demonic scythe blade trail, thick in the middle with sharp ends, black-violet core and magenta rim, sweeping from top left to bottom right', 448)]),
  'glow3': ('glow', 3, 3, [
    (None, 'a horizontal light trail', 0), (None, 'a horizontal light trail', 0),   # 画不直，刀光带改用 arc 展开（unwrap）
    ('telering', 'a circular danger zone ring seen straight from above: a bright red-orange double ring rim with claw-like inward spikes and faint runic scratches, inside only a very faint red haze', 448),
    ('telearrow', 'one bold stylized arrowhead chevron pointing right, red-orange hot metal glow with sharp edges and scratches', 128),
    ('speedlines', 'radial speed lines converging toward an empty black center, thin white streaks around the border', 448),
    ('windswirl', 'a circular swirl of white wind streaks seen from slightly above, empty center', 384),
    ('softglow', 'a soft round magical glow with subtle cloudy texture, bright center fading to black, white', 256),
    ('barrier', 'a curved vertical crescent energy shield wall seen from the side bulging to the right, cyan hexagon pattern, bright rim', 320),
    ('starring', 'a tilted elliptical ring of small golden stars and birds-eye dizzy swirl', 192)]),
  'decal': ('decal', 3, 3, [
    ('crack1', 'radial ground cracks seen from above, dark deep fissures branching outward from the center with broken stone edges, black and dark brown', 512),
    ('crack2', 'a different radial pattern of ground cracks seen from above, dark deep fissures with chipped slabs lifted around the center', 512),
    ('pool_dark', 'a puddle of bubbling black-violet corruption liquid seen from above, glossy highlights, irregular edge', 384),
    ('pool_poison', 'a puddle of bubbling toxic green slime seen from above, glossy highlights, bubbles, irregular edge', 384),
    ('pool_oil', 'a puddle of glossy black oil seen from above with rainbow sheen, irregular edge', 384),
    ('pool_ice', 'a sheet of cracked blue ice with frost crystals seen from above, irregular edge', 384),
    ('blood1', 'a violent splash of crimson blood spraying to the right, droplets and thin streaks with a dense origin at the left', 256),
    ('blood2', 'a different splash of crimson blood spraying to the upper right, thick strands breaking into droplets, origin at the lower left', 256),
    ('blood3', 'a small flat blood splatter stain on the ground seen from above, dark crimson, irregular edge with droplets', 160)]),
  'bg_moon': ('scene', 1, 1, [('scn_moon', 'a colossal evil purple moon with a grinning demon face made of craters and glowing eyes hanging over a desolate grey lunar wasteland, black starry sky with violet nebula, ruined towers', 960)]),
  'bg_curtain': ('scene', 1, 1, [('scn_curtain', 'a closed gothic puppet theater stage curtain filling the whole frame, heavy deep violet velvet folds, gold tassels, embroidered roses and lace trim, spotlight glow', 960)]),
  'bg_city': ('scene', 1, 1, [('scn_city', 'a neon back-alley city skyline at night, crooked tenement buildings with lit windows, water towers, fire escapes, hanging wires, purple haze and rain', 960)]),
  'bg_cosmos': ('scene', 1, 1, [('scn_cosmos', 'deep outer space with a grand spiral galaxy, colorful nebula clouds of fire, ice, light and darkness, countless stars', 960)]),
  'bg_void': ('scene', 1, 1, [('scn_void', 'a dark spirit realm: blue-black mist, drifting ghost flames, broken torii gates and a huge pale moon behind clouds', 960)]),
}

place = lambda n: 'world' if n.startswith('o_') else 'cutin' if n.startswith('scn_') else 'fx'   # 场景大图不进开打前要齐的特效包，用到再下

def ref_sheet():
    """画风参考：现成的好素材拼一张白底图"""
    p = os.path.join(SRC, '_ref.png')
    if os.path.exists(p): return p
    L = ['fx/sf_c4', 'fx/sb_tomb', 'fx/sf_emp', 'fx/pe_gate', 'fx/sf_m18', 'fx/enCage', 'fx/enSpike', 'fx/grenade', 'world/p_chest', 'world/p_crates', 'world/p_cauldron', 'world/p_lowGrave']
    im = Image.new('RGB', (1024, 768), 'white')
    for i, n in enumerate(L):
        a = Image.open(os.path.join(FINAL, n + '.webp')).convert('RGBA'); a.thumbnail((210, 210)); s = min(210 / a.width, 210 / a.height); a = a.resize((round(a.width * s), round(a.height * s)), Image.LANCZOS)
        im.paste(a, ((i % 4) * 256 + (256 - a.width) // 2, (i // 4) * 256 + (256 - a.height) // 2), a)
    os.makedirs(SRC, exist_ok=True); im.save(p); return p

def gen(name):
    kind, c, r, L = SHEETS[name]; out = os.path.join(SRC, name + '.png')
    if os.path.exists(out): return name + ' 已有'
    items = '; '.join(f'({i + 1}) {d}' for i, (_, d, _) in enumerate(L)) if len(L) > 1 else L[0][1]
    if kind == 'one': prompt, size = f'{items}, {LOOK}. A single isolated object, full view, centered, front view, plain pure white background, no cast shadow, no text.', '1024x1536'
    elif kind == 'solid': prompt, size = SOLID.format(n=len(L), c=c, r=r, items=items), '2048x2048'
    elif kind == 'glow': prompt, size = GLOW.format(n=len(L), c=c, r=r, items=items), '2048x2048'
    elif kind == 'decal': prompt, size = DECAL.format(n=len(L), c=c, r=r, items=items), '2048x2048'
    else: prompt, size = SCENE.format(items=items), '1536x1024'
    cmd = [sys.executable, GI] + (['edit', prompt, '-i', ref_sheet()] if kind in ('one', 'solid') else ['gen', prompt]) + ['-m', MODEL, '-s', size, '-q', 'high', '-o', out]
    for k in range(4):
        t = time.time(); p = subprocess.run(cmd, capture_output=True, text=True)
        if p.returncode == 0 and os.path.exists(out): return f'{name} 完成 {time.time() - t:.0f}s {p.stderr.strip().splitlines()[-1][:120] if p.stderr.strip() else ""}'
        print(name, '第', k + 1, '次失败', (p.stderr or p.stdout)[-300:], flush=True); time.sleep(75 if '429' in p.stderr else 15)
    return name + ' 失败'

HOLES = {'st_root', 'ropenet', 'chainlink', 'hook', 'chainblade', 'nailbat', 'holyhammer', 'o_cage', 'o_hellcage', 'goldcage', 'o_confuse', 'o_valve', 'o_barricade', 'o_bonfire', 'o_breaker', 'o_effigy', 'o_gasbot', 'o_generator', 'kite', 'crack1', 'crack2', 'blood1', 'blood2', 'o_iceheart'}   # 中间有镂空的：围在里面的纯白也去掉；别的东西里面的白是雪、骨头、高光，留着

def drop_white(im, holes=False):
    """白底 → 透明：从四边泛洪，再把边缘上掺的白按比例去掉"""
    a = np.array(im.convert('RGB')).astype(np.float32); lo = a.min(-1); near = lo > 236
    lab, _ = nd.label(near); edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])); bg = np.isin(lab, edge[edge > 0]); out = bg
    if holes: cnt = np.bincount(lab.ravel()); big = np.where(cnt > 60)[0]; out = bg | np.isin(lab, big[big > 0]) & (lo > (225 if holes == 2 else 246))
    soft = nd.binary_dilation(out, iterations=2) & ~out; al = np.where(out, 0, 255.0); al = np.where(soft, np.clip((255 - lo) * 3.2, 0, 255), al)
    f = np.maximum(al, 1)[..., None] / 255; rgb = np.where(soft[..., None], np.clip((a - 255 * (1 - f)) / f, 0, 255), a)
    return Image.fromarray(np.dstack([rgb, al]).astype(np.uint8), 'RGBA')

def cells(im, c, r, black):
    """按格切：东西伸出格线时跟着连通块走（连通块按重心归格），别的格的部分涂回底色"""
    if c * r == 1: return [im]
    a = np.array(im); H, W = a.shape[:2]; q = 4; ink = (a.max(-1) > 30) if black else (a.min(-1) < 238); s = ink[:H // q * q, :W // q * q].reshape(H // q, q, W // q, q).any((1, 3))
    lab, n = nd.label(nd.binary_dilation(s, iterations=5 if black else 2)); own = np.full(n + 1, -1)
    for k, (cy, cx) in enumerate(nd.center_of_mass(s, lab, range(1, n + 1)), 1): own[k] = min(r - 1, int(cy / (H / q) * r)) * c + min(c - 1, int(cx / (W / q) * c))
    who = np.repeat(np.repeat(own[lab], q, 0), q, 1); who = np.pad(who, ((0, H - who.shape[0]), (0, W - who.shape[1])), constant_values=-1); out = []
    for i in range(c * r):
        m = who == i; ys, xs = np.where(m); b = np.where(m[..., None], a, 0 if black else 255).astype(np.uint8); p = 12
        out.append(Image.fromarray(b[max(0, ys.min() - p):ys.max() + p, max(0, xs.min() - p):xs.max() + p]) if len(ys) else im.crop((0, 0, 8, 8)))
    return out

def cut(name):
    kind, c, r, L = SHEETS[name]; src = os.path.join(SRC, name + '.png')
    if not os.path.exists(src): return name + ' 没有原图'
    im = Image.open(src).convert('RGB')
    for (n, _, m), cell in zip(L, cells(im, c, r, kind == 'glow')):
        if not n: continue
        if kind == 'scene': a = cell.resize((m, round(m * cell.height / cell.width)), Image.LANCZOS)
        elif kind == 'glow': a = fit(glow_to_rgba(cell, 18), m)
        else: a = fit(drop_white(cell, 2 if n in ('o_hellcage', 'crack1', 'blood1', 'blood2') else n in HOLES), m)
        d = os.path.join(FINAL, place(n)); a.save(os.path.join(d, n + '.webp'), 'WEBP', quality=90, method=6)
    return name + ' 切好 ' + str(len(L))

def unwrap():
    """月牙刀光 arc 沿外缘展开成一条横带 slashband（横 = 从刀尾到刀头，上 = 刀口外缘）；游戏里再按任意半径 / 角度弯回去（engine/fx.js drawArcBand）"""
    a = np.array(Image.open(os.path.join(FINAL, 'fx', 'arc.webp')).convert('RGBA')).astype(np.float32); H, W = a.shape[:2]; al = a[..., 3]; cx, cy = W * 0.2, H * 0.5; N, M, w = 512, 112, W * 0.36
    A = np.linspace(-1.86, 1.86, N); rs = np.arange(0, W * 1.1); X = np.clip(cx + np.cos(A)[:, None] * rs, 0, W - 1).astype(int); Y = np.clip(cy + np.sin(A)[:, None] * rs, 0, H - 1).astype(int)
    ins = (cx + np.cos(A)[:, None] * rs < W) & (cx + np.cos(A)[:, None] * rs >= 0) & (cy + np.sin(A)[:, None] * rs < H) & (cy + np.sin(A)[:, None] * rs >= 0)
    hot = (nd.uniform_filter(al, 5)[Y, X] > 150) & ins; R = np.array([rs[np.where(h)[0].max()] if h.any() else np.nan for h in hot]); ok = ~np.isnan(R); R = nd.gaussian_filter1d(np.interp(np.arange(N), np.where(ok)[0], R[ok]), 14)
    r = R[None, :] + 8 - np.linspace(0, w, M)[:, None]; x, y = cx + np.cos(A) * r, cy + np.sin(A) * r
    out = np.stack([nd.map_coordinates(a[..., k] * (al / 255 if k < 3 else 1), [y, x], order=1, cval=0) for k in range(4)], -1); f = np.maximum(out[..., 3:], 1) / 255; out[..., :3] = np.clip(out[..., :3] / f, 0, 255)
    fade = np.clip(np.minimum(np.arange(N), N - 1 - np.arange(N)) / 40, 0, 1); out[..., 3] *= fade * np.clip((M - np.arange(M))[:, None] / 30, 0, 1); Image.fromarray(out.astype(np.uint8), 'RGBA').save(os.path.join(FINAL, 'fx', 'slashband.webp'), 'WEBP', quality=92, method=6)

def review(names, out):
    ft = ImageFont.truetype('/System/Library/Fonts/Hiragino Sans GB.ttc', 13); L = [(n, s) for s in names for n, _, _ in SHEETS[s][3] if n]; c, w, h = 9, 200, 220
    im = Image.new('RGB', (c * w, ((len(L) + c - 1) // c) * h), (58, 66, 84)); d = ImageDraw.Draw(im)
    for i, (n, _) in enumerate(L):
        p = os.path.join(FINAL, place(n), n + '.webp')
        if not os.path.exists(p): continue
        a = Image.open(p).convert('RGBA'); size = a.size; a.thumbnail((w - 10, h - 26)); x, y = (i % c) * w, (i // c) * h; im.paste(a, (x + (w - a.width) // 2, y + (h - 22 - a.height) // 2), a); d.text((x + 4, y + h - 19), f'{n} {size[0]}x{size[1]}', fill=(250, 235, 150), font=ft)
    im.save(out); return out

EXTRA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'detail_extra.json')   # 单件补的图：{名字: [类型, 最长边像素, 描述]}

def one(name, kind, m, desc):
    """单件补图：出一张 1024² 的图，切好，登记进 detail_extra.json。同一时间全机最多 2 张在出（文件锁）"""
    import fcntl, json
    os.makedirs(SRC, exist_ok=True); out = os.path.join(SRC, 'x_' + name + '.png'); ref_sheet()
    if not os.path.exists(out):
        tail = {'solid': f'{desc}. {LOOK}. A single isolated object, full view, centered, side-scroller front view, richly detailed, never flat or geometric, plain pure white background, no ground, no cast shadow, no text.',
                'glow': f'{desc}. A single visual effect texture centered on a pure solid black background (#000000), high-quality hand-painted 2D anime action game VFX like Dungeon Fighter Online: white-hot core, layered energy, wisps and sparks, never flat vector shapes, nothing touching the edges, no text, no characters.',
                'decal': f'{desc}. A single ground decal seen straight from above, centered, plain pure white background, hand-painted 2D action RPG style, rich texture, irregular natural edges, no cast shadow, no text.'}[kind]
        cmd = [sys.executable, GI] + (['edit', tail, '-i', ref_sheet()] if kind == 'solid' else ['gen', tail]) + ['-m', MODEL, '-s', '1024x1024', '-q', 'high', '-o', out]
        for k in range(5):
            slot = open(f'/tmp/dawnbreak-detail-art.{(os.getpid() + k) % 2}.lock', 'w'); fcntl.flock(slot, fcntl.LOCK_EX)
            p = subprocess.run(cmd, capture_output=True, text=True); slot.close()
            if p.returncode == 0 and os.path.exists(out): break
            print('第', k + 1, '次失败', (p.stderr or p.stdout)[-200:], flush=True); time.sleep(75 if '429' in p.stderr else 12)
        else: sys.exit(name + ' 出图失败')
    a = Image.open(out).convert('RGB'); a = fit(glow_to_rgba(a, 18), m) if kind == 'glow' else fit(drop_white(a, 1 if kind == 'decal' or '镂空' in sys.argv else 0), m)
    a.save(os.path.join(FINAL, place(name), name + '.webp'), 'WEBP', quality=90, method=6)
    with open(EXTRA + '.lock', 'w') as lk:
        fcntl.flock(lk, fcntl.LOCK_EX); D = json.load(open(EXTRA)) if os.path.exists(EXTRA) else {}; D[name] = [kind, m, desc]
        with open(EXTRA, 'w') as f: json.dump(dict(sorted(D.items())), f, ensure_ascii=False, indent=1); f.write('\n')
    print(name, a.size, os.path.join(FINAL, place(name), name + '.webp'))

def main():
    """detail_art.py gen|cut|review <表名,…|all> [输出.png]
       detail_art.py one <素材名> <solid|glow|decal> <最长边像素> "<英文描述>" [镂空]      单件补图"""
    if sys.argv[1] == 'one': return one(sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5])
    act, sel = sys.argv[1], sys.argv[2]; names = list(SHEETS) if sel == 'all' else sel.split(',')
    if act == 'gen':
        os.makedirs(SRC, exist_ok=True); ref_sheet()
        with ThreadPoolExecutor(int(os.environ.get('PAR', 2))) as ex:
            for m in ex.map(gen, names): print(m, flush=True)
    elif act == 'cut':
        for n in names: print(cut(n))
        if 'glow2' in names: unwrap()
    else: print(review(names, sys.argv[3]))

if __name__ == '__main__': main()
