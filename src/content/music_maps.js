/* =====================================================================
   地下城的曲子：每张图一首（docs/SOUND.md）。以前 120 张图只有 4 首
   对照官方：几乎每张图都有自己的场内曲和领主曲；同一个地区的曲子用同一套乐器，听得出是一家，又分得清是哪一张
   写法：mapSong(图 id, 调式, 速度, 主音, 主歌和弦, 副歌和弦, 四小节旋律, 配器)
     和弦 = 调内级数（1~7）；旋律记号和 partMel 一样（数字 = 调内音级，. 延长，- 休止，一个记号 = 八分音符）
     编成 16 小节：主歌 A → A'（收在主音）→ 副歌 B（A 的倒影，换一件乐器）→ A''（加二声部）；正拍上不在和弦里的音自动挪到最近的和弦音
   配器 o：li 主奏 / l2 副歌主奏 / lo 八度 / lv 音量；arp [次序, 每几个十六分音符, 乐器, 八度, 音量]；bass [图样, 乐器, 八度, 音量]；pad [乐器, 八度, 音量, 每几个]；dr 打起来才进的鼓；am 一直在响的打击乐（这张图的底色）；bar 12 = 三拍子 / 六八拍
   领主房：content/music_bosses.js 的地区领主曲 + 这张图自己的旋律（mapBoss）
   ===================================================================== */
const MAP_TUNE = {};   // 图 id → { mel, sc, pal }（测试、领主曲用）
function tuneChord(SC, d) { const r = SC[(d - 1) % 7], at = k => SC[(d - 1 + k) % 7] + 12 * Math.floor((d - 1 + k) / 7) - r, x = at(2), f = at(4); return [r, [0, x, f, 12, x + 12]]; }
// 正拍上的音挪到和弦里
function tuneSnap(toks, degs, n) {
  return toks.map((tk, i) => {
    if (i % (n / 2) || !/^-?\d+$/.test(tk)) return tk;
    const d = degs[Math.floor(i / n)] - 1, ok = x => [0, 2, 4].includes((((x - d) % 7) + 7) % 7); let v = +tk;
    for (let k = 0; k < 4; k++) { if (ok(v + k)) return String(v + k); if (ok(v - k)) return String(v - k); }
    return tk;
  });
}
const tuneNums = L => L.filter(t => /^-?\d+$/.test(t)).map(Number);
function tuneForm(mel, pr, pb, n) {
  const A = mel.trim().split(/\s+/), P = pr.trim().split(' ').map(Number), Q = pb.trim().split(' ').map(Number), N = tuneNums(A), mid = Math.round(N.reduce((a, b) => a + b, 0) / N.length);
  const P2 = [...P.slice(0, 3), 1], home = Math.round(tuneNums(A.slice(3 * n)).slice(-1)[0] / 7) * 7 || 0;
  const cad = n === 8 ? [home + 2, '.', home + 1, '.', home, '.', '.', '-'] : [home + 2, home + 1, '.', home, '.', '-'], A2 = [...A.slice(0, 3 * n), ...cad.map(String)];
  const B = A.map((t, i) => { const b = Math.floor(i / n), s = A[(b ^ 1) * n + i % n]; return /^-?\d+$/.test(s) ? String(clamp(mid + 2 - (+s - mid), mid - 3, mid + 7)) : s; });   // 倒影 + 前后小节互换
  for (let b = 0; b < 4; b++) if (B[b * n] === '.') B[b * n] = String(mid + 2);
  return { degs: [...P, ...P2, ...Q, ...P2], toks: [tuneSnap(A, P, n), tuneSnap(A2, P2, n), tuneSnap(B, Q, n), tuneSnap(A2, P2, n)] };
}
function mapTune(id, sc, bpm, root, pr, pb, mel, o) {
  const SC = SCALES[sc], bar = o.bar || 16, n = bar / 2, F = tuneForm(mel, pr, pb, n), rest = Array(4 * n).fill('-').join(' '), [a, a2, b, a3] = F.toks.map(t => t.join(' '));
  const li = o.li || 'flute', l2 = o.l2 || li, lo = o.lo ?? 12, lv = o.lv || 0.06, low = a3.replace(/-?\d+/g, x => String(x - 2)), parts = [
    partMel([a, a2, rest, a3].join(' '), li, lo, lv), partMel([rest, rest, b, rest].join(' '), l2, o.l2o ?? lo, o.l2v || lv), partMel([rest, rest, rest, low].join(' '), l2, o.l2o ?? lo, (o.l2v || lv) * 0.45)];
  if (o.arp) parts.push(partArp([...o.arp[0]].map(x => x === '-' ? -1 : +x), ...o.arp.slice(1)));
  if (o.bass) parts.push(partBass(...o.bass));
  if (o.pad) parts.push(partPad(o.pad[0], o.pad[1], o.pad[2], bar === 12 ? ((o.pad[3] ?? 16) > 8 ? 12 : 6) : o.pad[3]));   // 三拍子一小节只有 12 格，铺底不能拖进下一小节
  if (o.chug) parts.push(partChug(...o.chug));
  if (o.dr) parts.push(partDrums(o.dr, o.dv || 1));
  if (o.am) parts.push(softly(partDrums(o.am, o.av || 1)));
  if (o.ex) parts.push(...o.ex);
  SONGS['map_' + id] = { bpm, root, scale: SC, bar, wet: o.wet ?? 1, vol: (MAP_VOL[id] || 1), chords: F.degs.map(d => tuneChord(SC, d)), parts };
  MAP_TUNE[id] = { mel: a + ' ' + a2, sc, bar };
}
// 各曲调到一样响（VOL=1 node test/music_maps.mjs 量出来的，改了配器要重量）
const MAP_VOL = { lorien: 1.11, lorien_deep: 1.05, dark_woods: 1.54, dark_woods_deep: 0.97, thunder_ruins: 0.8, venom_ruins: 1.26, frozen_woods: 1.41, graca: 0.71, blazing_graca: 0.6, dark_thunder: 0.94, dragon_tower: 1.02, puppet_hall: 1.47, golem_tower: 0.89, dark_corridor: 1.29, lord_palace: 1.16, floating_castle: 1.2, purgatory: 0.65, polar_day: 1.31, second_spine: 1.11, forbidden_land: 0.68, shallow_haunt: 1.39, darkelf_tomb: 1.21, lava_cave: 0.59, king_ruins: 0.95, darkcity_gate: 0.96, neipera: 1.03, frozen_heart: 1.05, lik_well: 1.08, ridge: 0.93, white_ruins: 1.41, bwanga_dojo: 0.57, ice_palace: 1.57, skasa_nest: 0.79, fallen_bandits: 1.34, hamelin: 1.21, gent_outskirts: 1.08, gent_east: 0.92, gent_south: 0.8, bilmark: 1.19, wailing_cave: 1.23, sea_pirates: 1.21, west_line: 0.81, heis: 1.63, arden: 0.78, grand_fire: 0.62, plague_source: 1.36, kartel_origin: 0.82, holy_war: 0.9, secret_zone: 1.14, old_wail: 1.11, old_winter: 0.86, iris_raid: 1.2, law_gate: 1.11, wit_gate: 1.32, pain_gate: 0.79, siroco_coffin: 1.09, an_hull: 0.82, an_pillar: 0.72, an_volcano: 0.6, an_heart: 0.82, pw_kore: 1.18, pw_furtz: 1.09, pw_trombe: 1.04, pw_grandine: 1.03, ozma_ruin: 0.64, ozma_despair: 0.94, ozma_terror: 0.76, ozma_p2_elerinon: 0.66, ozma_p2_armis: 0.65, ozma_p2_throne: 0.65, raid_si_gate: 0.69, raid_si_mirror: 0.97, raid_si_coffin: 0.8, raid_an_fog: 0.78, raid_an_rock: 0.64, raid_an_flesh: 0.8, abyss_gf: 0.78, abyss_sky: 0.8, abyss_spine: 0.84, abyss_forbidden: 0.79, abyss_darkelf: 0.82, abyss_snow: 0.78, abyss_norsemar: 0.76, abyss_train: 0.78, abyss_timegate: 0.72, abyss_siroco: 0.8 };
const mapSong = (id, sc, bpm, root, pr, pb, mel, pal, o = {}) => mapTune(id, sc, bpm, root, pr, pb, mel, { ...pal, ...o });

/* ---- 格兰之森：木笛、拨弦、手鼓，民谣味 ---- */
const PAL_GF = { li: 'flute', l2: 'pluck', l2v: 0.1, lv: 0.07, arp: ['01232121', 2, 'pluck', -12, 0.06], bass: ['x.....x.x.......', 'bass', -24, 0.13], pad: ['strings', -12, 0.011, 8], dr: { k: 'x.......x.x.....', s: '....g.......g...', sh: 'x.x.x.x.x.x.x.x.' } };
mapSong('lorien', 'mix', 118, 62, '1 7 4 5', '4 1 4 5', '4 . 2 4 5 . 4 . 2 . 0 2 1 . . - 4 . 2 4 5 . 7 . 6 . 4 . 1 . . -', PAL_GF);
mapSong('lorien_deep', 'dor', 124, 57, '1 4 7 5', '3 7 4 5', '0 . 2 3 4 . 3 2 4 . . 6 5 . . - 7 . 6 4 5 . 4 3 2 . 3 4 1 . . -', PAL_GF, { li: 'whistle', lv: 0.055, dr: { k: 'x..x....x..x....', t: '......h.......l.', sh: '..x...x...x...x.' } });
mapSong('dark_woods', 'min', 96, 55, '1 6 4 5', '6 3 4 5', '4 . . 3 4 . . . 2 . . 1 2 . . . 0 . 2 . 4 . 5 . 4 . . . - . . -', PAL_GF, { li: 'oboe', lv: 0.06, l2: 'flute', l2v: 0.06, wet: 1.4, arp: ['0-2-3-2-', 2, 'koto', -12, 0.05], dr: { k: 'x.........x.....', wb: '....x.......x.h.', sh: '..x...x...x...x.' } });
mapSong('dark_woods_deep', 'phr', 110, 53, '1 2 1 7', '4 2 7 5', '0 . 1 . 0 . 4 . 3 . 1 . 0 . . - 4 . 5 . 4 . 7 . 5 . 4 . 1 . . -', PAL_GF, { li: 'reed', lv: 0.055, l2: 'oboe', l2v: 0.06, wet: 1.3, bass: ['x..x..x.x..x....', 'bass', -24, 0.14], dr: { ta: 'x.....l.x...h...', sh: 'x.xxx.xxx.xxx.xx' } });
mapSong('thunder_ruins', 'min', 134, 52, '1 7 6 5', '4 7 3 5', '7 . 7 6 4 . 6 . 7 . 9 . 8 . 7 . 4 . 4 3 2 . 4 . 6 . . 4 3 . . -', PAL_GF, { li: 'lead', lo: 12, lv: 0.05, l2: 'horn', l2v: 0.07, arp: ['0123', 1, 'pluck', 0, 0.03], dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', t: 'l.............hm', crash: 4 } });
mapSong('venom_ruins', 'loc', 112, 54, '1 2 4 7', '3 6 4 7', '0 3 . 2 4 . 3 . 0 3 . 5 4 . . - 7 6 . 4 5 . 3 . 2 4 . 1 0 . . -', PAL_GF, { li: 'marimba', lv: 0.12, l2: 'reed', l2v: 0.05, arp: ['0-3-2-4-', 1, 'marimba', -12, 0.05], dr: { k: 'x.....x...x.....', wb: 'h..h..l...h..h..', sh: '..x...x...x...x.' } });
mapSong('frozen_woods', 'min', 104, 59, '1 3 7 5', '6 7 1 5', '7 . . 4 6 . 4 . 2 . 4 . 3 . . - 7 . . 4 9 . 7 . 6 . 4 . 1 . . -', PAL_GF, { li: 'celesta', lv: 0.085, l2: 'flute', l2v: 0.065, wet: 1.5, arp: ['0243', 2, 'mbox', 0, 0.032], dr: { k: 'x.......x.......', sl: 'x.x.x.x.x.x.x.x.', s: '....g.......g...' } });
mapSong('graca', 'dor', 128, 50, '1 1 7 5', '4 4 7 5', '0 0 . 3 4 . 3 . 0 0 . 3 2 . . - 4 4 . 6 7 . 6 . 4 3 2 3 1 . . -', PAL_GF, { li: 'horn', lv: 0.085, l2: 'reed', l2v: 0.055, arp: 0, bass: ['x..x..x.x..x..5.', 'sawbass', -12, 0.1], dr: { ta: 'x..l..x.x.l.h...', k: 'x.......x.......', cp: '............x...', sh: 'x.xxx.xxx.xxx.xx' } });
mapSong('blazing_graca', 'des', 140, 52, '1 2 1 7', '4 2 7 2', '0 1 2 . 4 . 5 4 2 . 1 . 0 . . - 4 5 7 . 8 . 7 5 4 . 2 . 1 . . -', PAL_GF, { li: 'reed', lv: 0.06, l2: 'brass', l2v: 0.07, arp: 0, bass: ['x.xx..x.x.xx..5.', 'sawbass', -12, 0.1], dr: { ta: 'x..xl.x.x..xh.h.', k: 'x.....x.x.......', s: '....x.......x...', crash: 4 } });
mapSong('dark_thunder', 'loc', 92, 49, '1 2 5 2', '4 6 2 5', '4 . . . 3 . 1 . 0 . . . - . 1 . 3 . . . 4 . 6 . 5 . . . 3 . . -', PAL_GF, { li: 'horn', lv: 0.08, l2: 'oboe', l2v: 0.06, wet: 1.6, arp: ['0-1-', 4, 'bell', 0, 0.035], bass: ['x.......x...x...', 'sawbass', -12, 0.1], pad: ['choiro', 0, 0.006, 16], dr: { ta: 'x.......l.....l.', gg: 'x...............', k: 'x..x............' } });

/* ---- 天空之城：竖琴、弦乐、管风琴，越往上越庄重 ---- */
const PAL_SKY = { li: 'oboe', lv: 0.06, l2: 'flute', l2v: 0.065, wet: 1.3, arp: ['01234321', 1, 'pluck', 12, 0.022], bass: ['x.......x.......', 'bass', -24, 0.13], pad: ['strings', -12, 0.015, 8], dr: { k: 'x.......x.......', s: '....g.......g...', h: 'x.x.x.x.x.x.x.x.' } };
mapSong('dragon_tower', 'dor', 130, 57, '1 7 4 5', '6 7 4 5', '0 . 4 . 4 3 4 . 6 . 4 . 3 . 2 . 0 . 4 . 4 5 6 . 7 . . 6 4 . . -', PAL_SKY, { li: 'brass', lv: 0.075, l2: 'horn', l2v: 0.07, dr: { k: 'x...x...x...x.x.', s: '..x.x.x...x.x.xx', crash: 4 } });
mapSong('puppet_hall', 'har', 132, 60, '1 4 5 5', '6 4 2 5', '4 . 3 . 2 . 4 . . . 0 . 3 . 2 . 1 . 2 . . 1 . -', PAL_SKY, { bar: 12, li: 'mbox', lv: 0.1, l2: 'celesta', l2v: 0.09, arp: ['0-21-2', 2, 'mbox', -12, 0.045], bass: ['x...........', 'tuba', -24, 0.11], pad: 0, dr: { k: 'x...........', wb: '....h...h...', s: '....g...g...' }, am: { ck: 'x...o...o...' } });
mapSong('golem_tower', 'min', 98, 48, '1 4 1 5', '6 4 7 5', '0 . . 0 2 . 0 . 3 . . 2 0 . . - 0 . . 0 4 . 3 . 2 . 1 . 1 . . -', PAL_SKY, { li: 'tuba', lo: 0, lv: 0.17, l2: 'horn', l2o: 12, l2v: 0.08, arp: 0, bass: ['x...x...x...x...', 'sawbass', -12, 0.09], dr: { ta: 'x.......x.......', cl: '....x.......x.h.', k: 'x.......x..x....' } });
mapSong('dark_corridor', 'loc', 88, 50, '1 6 2 5', '4 2 6 5', '4 . 3 . 4 . . . 6 . 5 . 3 . . . 2 . 3 . 5 . 4 . 3 . . . - . . -', PAL_SKY, { li: 'organ', lv: 0.07, l2: 'vsolo', l2v: 0.05, wet: 1.7, arp: ['0-2-1-3-', 2, 'bell', 0, 0.025], pad: ['choiro', 0, 0.006, 16], dr: { hb: 'x.g.....x.g.....', ta: '............l...' } });
mapSong('lord_palace', 'har', 116, 57, '1 5 4 5', '6 7 4 5', '7 . 6 7 8 . 7 6 4 . 5 6 7 . . - 5 . 4 5 6 . 5 4 2 . 3 4 6 . . -', PAL_SKY, { li: 'clav', lv: 0.075, l2: 'organ', l2v: 0.065, arp: ['0123', 1, 'clav', 0, 0.026], pad: ['organs', -12, 0.014, 16], dr: { k: 'x.....x.x.......', s: '....x.......x...', ta: 'l...............' } });
mapSong('floating_castle', 'lyd', 122, 60, '1 2 5 5', '6 2 4 5', '4 . 7 . 9 . 8 . 7 . 5 . 3 . . . 4 . 7 . 10 . 9 . 8 . . . 6 . . -', PAL_SKY, { li: 'strings1', lv: 0.05, l2: 'brass', l2v: 0.065, arp: ['0123432123434321', 1, 'pluck', 12, 0.024], dr: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', crash: 4 } });

/* ---- 天帷巨兽：教团的人声合唱、铜锣，巨兽身上的马林巴和心跳 ---- */
const PAL_BH = { li: 'vsolo', lv: 0.055, l2: 'oboe', l2v: 0.06, wet: 1.3, bass: ['x.......x.......', 'bass', -24, 0.14], pad: ['choir', 0, 0.005, 16], dr: { ta: 'x.......x...l...', sh: '..x...x...x...x.' } };
mapSong('temple_outskirts', 'phr', 106, 52, '1 2 7 1', '4 2 7 2', '0 . 1 . 0 . . . 3 . 1 . 0 . . - 4 . 5 . 4 . 3 . 1 . . . 0 . . -', PAL_BH, { dr: { ta: 'x.....x.x...l...', gg: 'x...............', sh: '..x...x...x...x.' } });
mapSong('treant_jungle', 'mix', 124, 57, '1 7 1 5', '4 1 7 5', '0 2 4 2 5 . 4 . 2 4 . 2 1 . . - 0 2 4 2 7 . 5 . 4 5 4 2 1 . . -', PAL_BH, { li: 'marimba', lv: 0.13, l2: 'whistle', l2v: 0.05, arp: ['0214', 2, 'marimba', -12, 0.07], pad: 0, wet: 0.9, dr: { k: 'x..x....x..x....', wb: 'x.h.x..hx.h.x.h.', sh: 'x.xxx.xxx.xxx.xx', t: '..............hl' } });
mapSong('purgatory', 'des', 120, 50, '1 2 7 1', '4 2 6 7', '0 . 4 . 5 4 2 . 1 . . 2 1 . 0 . 4 . 7 . 8 7 5 . 4 . 2 . 1 . . -', PAL_BH, { li: 'brass', lv: 0.08, l2: 'vsolo', l2v: 0.055, bass: ['x..x..x.x..x..5.', 'sawbass', -12, 0.1], dr: { ta: 'x..x..l.x..x.h.h', k: 'x.....x.x.......', s: '....x.......x...', crash: 4 } });
mapSong('polar_day', 'lyd', 94, 62, '1 2 7 5', '6 2 4 5', '4 . . 6 7 . . . 8 . 7 . 6 . 4 . 3 . . 4 6 . . . 4 . . . . . - -', PAL_BH, { li: 'bell', lv: 0.06, l2: 'vsolo', l2v: 0.045, wet: 1.6, arp: ['0234', 2, 'celesta', 0, 0.03], pad: ['strings', -12, 0.014, 16], dr: { k: 'x.......x.......', sl: '..x...x...x...x.', s: '....g.......g...' } });
mapSong('second_spine', 'loc', 84, 47, '1 2 1 5', '4 6 2 5', '0 . . . 1 . 0 . 3 . . . 1 . . . 0 . . . 4 . 3 . 1 . . . 0 . . -', PAL_BH, { li: 'horn', lv: 0.085, l2: 'reed', l2v: 0.05, wet: 1.5, arp: ['0---1---', 2, 'fm', 0, 0.02], dr: { ta: 'x.......l.......', t: '..........h...l.' }, am: { hb: 'x..g....x..g....' } });
mapSong('forbidden_land', 'phr', 134, 49, '1 2 7 1', '6 7 4 5', '7 . 8 . 7 . 4 . 5 . 4 . 3 . . - 7 . 8 . 10 . 8 . 7 . 5 . 4 . . -', PAL_BH, { li: 'brass', lv: 0.075, l2: 'vsolo', l2v: 0.055, bass: ['x.x.x.x.x.x.x.x.', 'sawbass', -12, 0.09], dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', gg: 'x...............', ta: '......l.......hh' } });

/* ---- 暗精灵 / 暗黑城：和声小调，骨头和木鱼，地底的回声 ---- */
const PAL_DE = { li: 'oboe', lv: 0.06, l2: 'koto', l2v: 0.08, wet: 1.4, arp: ['0-2-1-2-', 2, 'koto', -12, 0.04], bass: ['x.....x.x.......', 'bass', -24, 0.14], pad: ['strings', -12, 0.012, 16], dr: { k: 'x.......x.......', bo: '..x...x..hx...x.', s: '....g.......g...' } };
mapSong('shallow_haunt', 'har', 102, 55, '1 5 2 5', '4 1 2 5', '0 . 2 4 . 2 . 0 6 . . 4 . . - - 5 . 4 2 . 3 . 1 1 . . . - . . -', PAL_DE, { dr: { k: 'x.......x.......', bo: 'x.hx..x.h.x.x..h', ta: '............l...' } });
mapSong('spider_cave', 'hun', 140, 52, '1 1 2 5', '4 1 6 5', '0 2 3 2 4 3 2 3 0 2 3 2 6 . 4 . 7 6 4 3 4 3 2 3 2 . 1 . 4 . . -', PAL_DE, { li: 'koto', lv: 0.095, l2: 'reed', l2v: 0.05, arp: ['0313', 1, 'marimba', 0, 0.035], dr: { k: 'x..x..x.x..x..x.', bo: 'xhxxhxxhxxhxxhxh', s: '............g...' } });
mapSong('darkelf_tomb', 'min', 78, 52, '1 6 4 5', '6 3 4 5', '4 . . . 2 . 0 . 5 . . . 4 . 2 . 3 . . . 5 . 4 . 1 . . . . . - -', PAL_DE, { li: 'vsolo', lv: 0.055, l2: 'organ', l2v: 0.06, wet: 1.8, arp: ['0-1-2-1-', 4, 'bell', 0, 0.03], pad: ['choiro', 0, 0.006, 16], dr: { k: 'x..x............', bo: '........x.h.....', gg: 'x...............' } });
mapSong('lava_cave', 'des', 126, 49, '1 2 1 7', '4 5 2 1', '0 . 0 . 2 . 1 . 4 . 2 . 1 . . - 5 . 5 . 4 . 2 . 1 . 2 . 3 . . -', PAL_DE, { li: 'horn', lv: 0.09, l2: 'brass', l2v: 0.07, arp: 0, bass: ['x.xx..x.x.xx..x.', 'sawbass', -12, 0.1], dr: { ta: 'x.l.x..hx.l.x.hh', k: 'x.......x.......', cl: '....x.......x...' } });
mapSong('king_ruins', 'min', 108, 50, '1 3 7 5', '6 4 7 5', '0 . 0 1 2 . 4 . 4 . 3 . 2 . . . 1 . 1 2 3 . 1 . 4 . . . - . . -', PAL_DE, { li: 'brass', lv: 0.075, l2: 'organ', l2v: 0.07, pad: ['organs', -12, 0.014, 16], arp: 0, dr: { k: 'x...x...x...x...', s: 'x.xxx.x.x.xxx.xx', ta: 'l.......l.......', crash: 4 } });
mapSong('darkcity_gate', 'phr', 130, 50, '1 7 2 1', '6 7 2 5', '4 . 3 4 5 . 4 . 3 . 1 . 3 . . - 4 . 3 4 7 . 5 . 4 . 3 . 4 . . -', PAL_DE, { li: 'lead', lv: 0.05, l2: 'horn', l2v: 0.075, chug: ['x..xx...x..xx.X.', -12, 0.045], arp: 0, dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', bo: '..h...h...h...h.' } });
mapSong('neipera', 'loc', 90, 51, '1 5 2 6', '4 2 6 5', '0 . . 4 . . 7 . 5 . . 4 . . . - 8 . . 7 . . 5 . 4 . . . . . . -', PAL_DE, { li: 'reed', lv: 0.055, l2: 'vsolo', l2v: 0.055, wet: 1.7, arp: ['0-3-', 4, 'fm', 0, 0.022], pad: ['choiro', 0, 0.007, 16], dr: { ta: 'x.....l...x.....', hb: 'x..g....x..g....', bo: '......x.......h.' } });

/* ---- 万年雪山：雪橇铃、钟琴、山里的号角 ---- */
const PAL_SN = { li: 'horn', lv: 0.08, l2: 'celesta', l2v: 0.085, wet: 1.4, arp: ['0242', 2, 'celesta', 0, 0.03], bass: ['x.......x...5...', 'bass', -24, 0.13], pad: ['strings', -12, 0.015, 8], dr: { k: 'x.......x.......', sl: 'x.x.x.x.x.x.x.x.', s: '....g.......g...' } };
mapSong('frozen_heart', 'maj', 134, 60, '1 4 2 5', '6 3 4 5', '7 4 4 4 2 4 7 . 5 3 3 3 1 . . - 8 5 5 5 3 5 8 . 7 5 4 2 0 . . -', PAL_SN, { li: 'mbox', lv: 0.1, l2: 'whistle', l2v: 0.045, wet: 1.1, arp: ['0-21', 2, 'mbox', -12, 0.04], bass: ['x...5...x...5...', 'tuba', -24, 0.1], pad: 0, dr: { k: 'x...x...x...x...', s: 'x.xxx.x.x.xxxxxx' }, am: { ck: '..x...x...x...x.' } });   // 查理的玩具兵：发条进行曲
mapSong('lik_well', 'min', 104, 50, '1 7 6 5', '4 1 6 5', '0 . . 4 . . 3 . 1 . . 2 . . 1 . 0 . . 4 . . 5 . 4 . . 2 1 . . -', PAL_SN, { dr: { ta: 'x.......x.l.....', sl: 'x.x.x.x.x.x.x.x.', cl: '............h...' } });
mapSong('ridge', 'dor', 128, 57, '1 4 7 5', '3 7 4 5', '0 . 4 . 5 4 2 . 3 . 5 . 4 . 3 . 7 . 6 4 5 4 2 . 1 . 2 . 1 . . -', PAL_SN, { li: 'strings1', lv: 0.055, l2: 'horn', l2v: 0.08, arp: ['0121', 2, 'pluck', -12, 0.055], dr: { k: 'x..x....x..x....', ta: '......h.......l.', sl: 'x.x.x.x.x.x.x.x.', cp: '....x.......x...' } });
mapSong('white_ruins', 'min', 90, 55, '1 6 7 5', '4 7 3 5', '4 . . . 2 . 3 . 5 . . 4 2 . . . 3 . . . 1 . 2 . 1 . . . . . - -', PAL_SN, { li: 'piano', lv: 0.1, l2: 'strings1', l2v: 0.05, wet: 1.7, arp: ['0-2-4-2-', 2, 'celesta', 0, 0.025], dr: { k: 'x.......x.......', sl: '..x...x...x...x.', s: '............g...' } });
mapSong('bwanga_dojo', 'dor', 142, 50, '1 1 7 5', '4 1 7 5', '0 . 3 0 4 . 3 . 0 . 3 0 2 . . - 7 . 6 7 4 . 6 . 4 . 3 1 1 . . -', PAL_SN, { li: 'koto', lv: 0.1, l2: 'horn', l2v: 0.085, wet: 0.9, arp: 0, pad: 0, bass: ['x..x..x.x..x..x.', 'sawbass', -12, 0.09], dr: { ta: 'x.lx..l.x.lx.hhh', k: 'x.......x.......', cp: '....x.......x...', wb: 'h...h...h...h.h.' } });
mapSong('ice_palace', 'har', 144, 59, '1 4 5 5', '6 4 2 5', '7 . . . 6 . 7 . 9 . 8 . 6 . . . 4 . 5 . 6 . 4 .', PAL_SN, { bar: 12, li: 'celesta', lv: 0.1, l2: 'strings1', l2v: 0.05, arp: ['0-21-2', 2, 'clav', 0, 0.03], bass: ['x...5...5...', 'bass', -24, 0.13], pad: ['strings', -12, 0.013, 12], dr: { k: 'x...........', sl: 'x...x...x...', s: '....g...g...' } });   // 冰雪女王的舞会：圆舞曲
mapSong('skasa_nest', 'phr', 100, 47, '1 2 1 7', '6 2 4 5', '0 . . 0 4 . 3 . 1 . . . 0 . . - 0 . . 0 5 . 4 . 3 . 1 . 3 . . -', PAL_SN, { li: 'brass', lv: 0.085, l2: 'vsolo', l2v: 0.055, wet: 1.5, bass: ['x.....x.x.......', 'sawbass', -12, 0.11], pad: ['choiro', 0, 0.006, 16], dr: { ta: 'x.....x.l...x...', gg: 'x...............', k: 'x..x....x..x....', sl: '..x...x...x...x.' } });

/* ---- 诺斯玛尔 / 根特：前半是强盗和疯村，后半是卡勒特的军鼓 ---- */
const PAL_GT = { li: 'brass', lv: 0.075, l2: 'horn', l2v: 0.075, wet: 0.9, bass: ['x.x.x.x.x.x.5.x.', 'sawbass', -12, 0.09], pad: ['strings', -12, 0.014, 8], dr: { k: 'x...x...x...x...', s: 'x.xxx.x.x.xxx.xx', h: 'x.x.x.x.x.x.x.x.' } };
mapSong('fallen_bandits', 'dor', 136, 52, '1 3 1 7', '4 1 4 5', '0 0 3 . 4 . 3 . 0 0 6 . 4 . . - 0 0 3 . 4 . 6 . 7 6 4 3 1 . . -', PAL_GT, { li: 'harmon', lv: 0.05, l2: 'clav', l2v: 0.08, arp: ['0-1-', 2, 'clav', -12, 0.04], pad: 0, dr: { k: 'x.....x.x.......', s: '....x.......x..x', cp: '....x.......x...', sh: 'x.x.x.x.x.x.x.x.' } });
mapSong('hamelin', 'des', 116, 57, '1 2 1 7', '4 1 2 5', '0 1 2 4 . 2 1 2 1 0 . . 4 5 4 2 4 5 7 . 5 4 . -', PAL_GT, { bar: 12, li: 'whistle', lv: 0.06, l2: 'flute', l2v: 0.075, wet: 1.4, arp: ['012', 2, 'koto', -12, 0.045], bass: ['x.....5.....', 'bass', -24, 0.13], pad: 0, dr: { k: 'x.....x.....', wb: 'h...h.h...h.', sh: 'x.x.x.x.x.x.' } });   // 魔笛：六八拍的吉格舞
mapSong('gent_outskirts', 'min', 118, 50, '1 6 4 5', '3 7 6 5', '0 . 0 0 4 . 4 . 5 . 4 . 2 . . - 3 . 3 3 6 . 5 . 4 . . . 3 . . -', PAL_GT, { ex: [partChug('x...x.x.x...x.x.', -12, 0.035)] });
mapSong('gent_east', 'dor', 146, 52, '1 4 1 7', '6 4 7 5', '0 . 3 4 . 3 4 . 6 . 5 3 . 2 0 . 0 . 3 4 . 6 7 . 8 . 6 4 . 3 1 -', PAL_GT, { li: 'lead', lv: 0.05, l2: 'synlead', l2v: 0.045, chug: ['x.xxx.xxx.xxx.xX', -12, 0.045], dr: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxo', crash: 4 } });
mapSong('gent_south', 'har', 152, 47, '1 6 4 5', '6 7 4 5', '7 . 4 . 7 8 9 . 7 . . 5 2 . . - 5 . 3 . 5 6 7 . 8 . . 6 4 . . -', PAL_GT, { li: 'synlead', lv: 0.05, l2: 'brass', l2v: 0.075, chug: ['xxxxx.x.xxxxx.X.', -12, 0.05], dr: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x.xx', h: 'xxxxxxxxxxxxxxxx', ta: 'l...............', crash: 2 } });

/* ---- 远古 ---- */
mapSong('bilmark', 'dor', 132, 49, '1 7 1 4', '3 4 7 5', '0 . 7 . 6 . 4 . 3 . 6 . 4 . . - 0 . 7 . 9 . 7 . 5 . 3 . 0 . . -', PAL_GT, { li: 'sq', lv: 0.045, l2: 'fm', l2v: 0.06, arp: ['0134', 1, 'sq', 0, 0.016], pad: ['pad', -12, 0.012, 16], dr: { k: 'x...x...x...x...', s: '....x.......x...', cl: '..h...x...h...x.', h: '..x...x...x...x.' }, am: { ck: 'x.o.x.o.x.o.x.o.' } });
mapSong('wailing_cave', 'loc', 66, 45, '1 6 2 5', '4 2 6 5', '4 . . . . . 3 . 2 . . . . . 0 . 1 . . . 3 . . . 4 . . . - . . -', PAL_DE, { li: 'vsolo', lv: 0.07, l2: 'oboe', l2v: 0.055, wet: 2, arp: ['0---3---', 4, 'bell', 0, 0.03], pad: ['choiro', 0, 0.008, 16], bass: ['x...............', 'bass', -24, 0.15], dr: { hb: 'x.g.....x.g.....', ta: '............l...' } });

/* ---- 海上列车：车轮的节奏一直在，手风琴和口琴 ---- */
const PAL_TR = { li: 'harmon', lv: 0.05, l2: 'accord', l2v: 0.075, wet: 0.8, bass: ['x...5...x...5...', 'bass', -24, 0.14], am: { rl: 'x.h.....x.h.....' }, dr: { k: 'x.x.x.x.x.x.x.x.', s: '..x...x...x...xx', h: '..x...x...x...x.' } };
mapSong('sea_pirates', 'dor', 112, 55, '1 7 1 5', '4 1 7 5', '0 . 0 2 3 4 3 . 1 1 . . 0 . 0 2 3 4 4 . 3 1 . -', PAL_TR, { bar: 12, li: 'accord', lv: 0.08, l2: 'whistle', l2v: 0.05, arp: ['-12', 2, 'accord', -12, 0.025], bass: ['x.....5.....', 'tuba', -24, 0.12], am: { rl: 'x.h...x.h...' }, dr: { k: 'x.....x.....', s: '....x.....x.', cp: '......x.....', sh: 'x.x.x.x.x.x.' } });   // 海贼：船歌
mapSong('west_line', 'mix', 164, 57, '1 4 7 1', '4 1 2 5', '4 . 5 7 . 5 4 . 3 . 5 3 . 2 0 . 1 . 3 5 . 3 1 . 4 . 2 . 0 . . -', PAL_TR, { arp: ['0121', 2, 'pluck', -12, 0.06] });   // 夺回西部线：西部片
mapSong('heis', 'dor', 92, 53, '1 4 2 5', '3 6 2 5', '4 . . 3 4 . 6 . 5 . 3 . 5 . . - 3 . . 1 3 . 5 . 4 . . . 1 . . -', PAL_TR, { li: 'celesta', lv: 0.095, l2: 'oboe', l2v: 0.055, wet: 1.6, arp: 0, bass: ['x...3...5...o...', 'bass', -24, 0.15], pad: ['strings', -12, 0.011, 16], am: { rl: '........x.h.....' }, dr: { k: 'x.......x.......', h: 'x..xx..xx..xx..x', s: '....g.......g...' } });   // 雾都：慢爵士
mapSong('arden', 'min', 156, 49, '1 6 7 5', '4 6 7 5', '4 . 4 5 4 . 2 . 0 . 2 . 5 . . - 6 . 6 7 6 . 4 . 3 . 4 . 1 . . -', PAL_TR, { li: 'brass', lv: 0.08, l2: 'harmon', l2v: 0.05, chug: ['x.xxx.x.x.xxx.x.', -12, 0.045], pad: ['strings', -12, 0.015, 8], am: { rl: 'x.h.x.h.x.h.x.h.' }, dr: { k: 'x.x.x.x.x.x.x.x.', s: 'x.xxx.xxx.xxxxxx', crash: 2 } });

/* ---- 时空之门：钟摆一直在走，旧地图的旋律换了样子 ---- */
const PAL_TG = { li: 'horn', lv: 0.08, l2: 'celesta', l2v: 0.085, wet: 1.3, arp: ['0213', 2, 'bell', 0, 0.02], bass: ['x.......x.......', 'bass', -24, 0.14], pad: ['strings', -12, 0.015, 8], am: { ck: 'x...o...x...o...' }, dr: { k: 'x.....x.x.......', s: '....x.......x...' } };
mapSong('grand_fire', 'des', 136, 50, '1 2 7 1', '4 2 7 5', '4 . 2 4 5 . 4 . 1 . 0 1 3 . . - 8 . 6 5 6 . 3 . 4 . 2 1 0 . . -', PAL_TG, { li: 'flute', lv: 0.075, l2: 'brass', l2v: 0.075, dr: { ta: 'x..x..l.x..x.hh.', k: 'x.......x.......', s: '....x.......x...' } });
mapSong('plague_source', 'loc', 104, 50, '1 2 5 2', '4 2 6 5', '4 3 4 . 1 . . . 5 4 5 . 3 . . . 4 3 4 . 6 . 4 . 3 . 1 . 3 . . -', PAL_TG, { li: 'reed', lv: 0.055, l2: 'organ', l2v: 0.065, pad: ['organs', -12, 0.012, 16], dr: { k: 'x.......x.......', bo: 'x.h.x..hx.h.x.hh', cp: '............x...' } });
mapSong('kartel_origin', 'des', 124, 52, '1 2 1 7', '4 1 2 7', '0 . 1 2 1 0 . . 1 . 2 4 5 . . - 7 . 5 4 5 4 2 . 1 2 1 . 3 . . -', PAL_TG, { li: 'reed', lv: 0.06, l2: 'koto', l2v: 0.095, arp: ['0-2-', 2, 'koto', -12, 0.045], pad: 0, dr: { ta: 'x..h..x...h.h...', cp: '....x.......x...', sh: 'xxxxxxxxxxxxxxxx' } });
mapSong('holy_war', 'har', 134, 50, '1 4 6 5', '6 4 1 5', '0 . 2 . 4 . 5 4 3 . 5 . 7 . . - 5 . 4 5 7 . 5 . 4 . 6 . 4 . . -', PAL_TG, { li: 'brass', lv: 0.08, l2: 'organ', l2v: 0.07, pad: ['choir', 0, 0.006, 16], dr: { k: 'x...x...x...x...', s: '..x.x.x...x.x.xx', ta: 'l.......l.......', crash: 4 } });
mapSong('secret_zone', 'dor', 128, 52, '1 1 4 5', '6 7 4 5', '0 - 3 - 4 . 5 4 0 - 3 - 6 . . - 5 - 3 - 5 . 7 5 4 . 3 . 1 . . -', PAL_TG, { li: 'sq', lv: 0.045, l2: 'brass', l2v: 0.065, wet: 0.8, arp: ['0-1-2-1-', 1, 'sq', 0, 0.018], bass: ['x..x..x...x.x...', 'sawbass', -12, 0.1], pad: 0, dr: { k: 'x..x..x...x.x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', cl: '..............h.' } });
mapSong('old_wail', 'phr', 80, 48, '1 6 2 7', '4 2 6 5', '7 . . . 5 . 4 . 2 . . . 0 . . . 3 . 5 . 7 . 5 . 3 . . . 1 . . -', PAL_TG, { li: 'vsolo', lv: 0.06, l2: 'horn', l2v: 0.08, wet: 1.8, pad: ['choiro', 0, 0.006, 16], dr: { ta: 'x.......l.......', hb: 'x.g.....x.g.....', bo: '......x.......h.' } });
mapSong('old_winter', 'dor', 112, 55, '1 7 4 5', '3 4 7 5', '7 . 6 . 4 2 4 . 6 . 4 . 3 . . - 5 . 4 . 3 0 3 . 4 . . 3 1 . . -', PAL_TG, { li: 'horn', lv: 0.085, l2: 'strings1', l2v: 0.055, arp: ['0242', 2, 'celesta', 0, 0.028], dr: { k: 'x..x....x..x....', sl: 'x.x.x.x.x.x.x.x.', ta: '......l.......hh' } });
mapSong('iris_raid', 'har', 114, 57, '1 6 2 5', '4 7 3 5', '7 . 8 . 9 8 7 . 5 . 7 . 6 . 4 . 3 . 5 . 8 7 5 . 4 . 6 . 8 . . -', PAL_TG, { li: 'oboe', lv: 0.065, l2: 'vsolo', l2v: 0.055, wet: 1.5, arp: ['0123432123434321', 1, 'pluck', 12, 0.028], dr: { k: 'x.....x.x.......', s: '....g.......g...', h: 'x.x.x.x.x.x.x.x.', crash: 4 } });   // 吟游诗人的竖琴

/* ---- 希洛克：不协和的合唱 ---- */
const PAL_SI = { li: 'vsolo', lv: 0.06, l2: 'celesta', l2v: 0.08, wet: 1.6, arp: ['0-3-1-4-', 2, 'celesta', 0, 0.024], bass: ['x.......x.......', 'bass', -24, 0.15], pad: ['choiro', 0, 0.007, 16], dr: { k: 'x..x....x..x....', ta: '............l...', h: '..x...x...x...x.' } };
mapSong('law_gate', 'min', 112, 50, '1 5 6 3', '4 1 4 5', '4 . 3 . 2 . 1 . 1 . 3 . 4 . . - 4 . 5 . 7 . 5 . 4 . 3 . 2 . . -', PAL_SI, { li: 'organ', lv: 0.07, l2: 'clav', l2v: 0.08, arp: ['0121', 2, 'clav', 0, 0.035], pad: ['organs', -12, 0.013, 16], dr: { k: 'x...x...x...x...', s: '....x.......x...', gg: 'x...............' } });   // 法则：规规矩矩的管风琴
mapSong('wit_gate', 'hun', 106, 55, '1 5 1 2', '4 1 6 5', '7 6 4 . 3 4 6 4 . . 3 - 4 3 2 . 0 2 1 3 5 . . -', PAL_SI, { bar: 12, li: 'oboe', lv: 0.065, l2: 'koto', l2v: 0.09, arp: ['0-2-1-', 2, 'koto', -12, 0.04], bass: ['x.....5.....', 'bass', -24, 0.14], dr: { k: 'x.....x.....', cp: '......x.....', sh: 'x.xx.xx.xx.x' } });   // 魅惑：转圈的舞
mapSong('pain_gate', 'phr', 142, 47, '1 2 1 7', '6 7 2 5', '4 4 . 5 4 . 3 . 1 1 . 3 1 . . - 4 4 . 5 7 . 5 . 6 . 3 . 1 . . -', PAL_SI, { li: 'synlead', lv: 0.05, l2: 'vsolo', l2v: 0.055, wet: 1, arp: 0, chug: ['xx.xx.xxxx.xx.X.', -12, 0.05], dr: { k: 'xx.xx.x.xx.xx.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', crash: 4 } });
mapSong('siroco_coffin', 'loc', 72, 46, '1 2 5 6', '4 2 6 5', '0 . . . 4 . . . 3 . . . 1 . . . 6 . . . 4 . 5 . 3 . . . - . . -', PAL_SI, { li: 'vsolo', lv: 0.07, l2: 'horn', l2v: 0.08, wet: 2, arp: ['0---4---', 4, 'fm', 0, 0.022], dr: { ta: 'x.......l.......', gg: 'x...............', hb: 'x.g.....x.g.....' } });

/* ---- 安徒恩：铁壳里的心跳 ---- */
const PAL_AN = { li: 'brass', lv: 0.08, l2: 'horn', l2v: 0.085, wet: 1.2, bass: ['x.....x.x.......', 'sawbass', -12, 0.1], pad: ['choiro', 0, 0.006, 16], am: { hb: 'x..g....x..g....' }, dr: { k: 'x.......x.......', ta: 'x.....l.x...h...', cl: '....x.......x...' } };
mapSong('an_hull', 'min', 98, 46, '1 1 6 5', '4 6 7 5', '0 . . 2 . . 4 . 3 . . 2 . . 0 . 5 . . 4 . . 2 . 1 . . . 4 . . -', PAL_AN, { li: 'horn', lv: 0.09, l2: 'fm', l2v: 0.06, wet: 1.6, am: { hb: 'x..g....x..g....', cl: '..............x.' } });
mapSong('an_pillar', 'phr', 132, 48, '1 7 1 2', '6 7 4 5', '0 4 . 0 5 . 4 . 3 . 1 . 3 . . - 0 4 . 0 7 . 5 . 4 5 3 . 1 . . -', PAL_AN, { chug: ['x..x..x.x..x..x.', -12, 0.045], dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', ta: '..............hh', crash: 4 } });
mapSong('an_volcano', 'des', 126, 45, '1 2 4 1', '6 2 7 5', '7 . 5 4 5 . 2 . 1 . 5 . 3 . . - 7 . 8 10 8 . 7 . 5 . 4 . 2 . . -', PAL_AN, { l2: 'vsolo', l2v: 0.06, dr: { ta: 'x.xx..l.x.xx.h.h', k: 'x.......x.......', s: '....x.......x...', crash: 4 } });
mapSong('an_heart', 'loc', 82, 44, '1 2 1 5', '4 6 2 5', '0 . 3 . . . 2 . 1 . 5 . . . 3 . 0 . 4 . . . 6 . 4 . 6 . . . . -', PAL_AN, { li: 'vsolo', lv: 0.065, l2: 'reed', l2v: 0.055, wet: 1.7, am: { hb: 'x.g...x.x.g...x.' }, dr: { ta: 'x.......l.....h.', k: 'x.....x.x.....x.' } });

/* ---- 能源中心：机器自己就是节奏 ---- */
const PAL_PW = { li: 'fm', lv: 0.06, l2: 'brass', l2v: 0.07, wet: 0.9, bass: ['x.x.x.x.x.x.x.x.', 'sawbass', -12, 0.095], pad: ['pad', -12, 0.012, 16], dr: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' } };
mapSong('pw_kore', 'dor', 124, 50, '1 4 1 7', '3 4 7 5', '0 . 2 3 . 4 3 . 5 3 . - 0 . 2 4 . 7 6 . 4 3 . -', PAL_PW, { bar: 12, li: 'horn', lv: 0.085, l2: 'accord', l2v: 0.08, bass: ['x.x.5.x.x.5.', 'tuba', -24, 0.12], am: { st: '......x.....', cl: 'x...........' }, dr: { k: 'x.....x.....', s: '....x.....x.', cl: 'h..x..h..x..' } });   // 锅炉：活塞的三连音
mapSong('pw_furtz', 'min', 138, 52, '1 1 6 7', '4 6 7 5', '4 . 4 . 4 3 2 . 4 . 4 . 4 5 7 . 5 . 5 . 5 4 2 . 3 . 1 . 3 . . -', PAL_PW, { li: 'sq', lv: 0.045, l2: 'lead', l2v: 0.05, arp: ['0102', 1, 'pluck', 0, 0.04], am: { rl: 'x...h...x...h...' }, dr: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', cl: '..............x.' } });   // 传送带：一刻不停的十六分音符
mapSong('pw_trombe', 'hun', 144, 49, '1 2 1 5', '6 1 4 5', '0 7 . 6 7 . 4 . 5 8 . 7 5 . . - 0 7 . 6 9 . 7 . 6 4 . 3 1 . . -', PAL_PW, { li: 'synlead', lv: 0.045, l2: 'fm', l2v: 0.065, arp: ['0314', 1, 'sq', 12, 0.015], dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxo', crash: 4 } });   // 断电缆：噼啪的方波
mapSong('pw_grandine', 'loc', 92, 50, '1 4 2 6', '3 2 6 5', '4 . 6 . 7 . . . 5 . 3 . 4 . . . 3 . 5 . 8 . 7 . 5 . 4 . 2 . . -', PAL_PW, { li: 'celesta', lv: 0.095, l2: 'vsolo', l2v: 0.06, wet: 1.8, arp: ['0-4-1-3-', 2, 'bell', 0, 0.02], bass: ['x.......x.......', 'bass', -24, 0.15], pad: ['choiro', 0, 0.007, 16], dr: { hb: 'x.g.....x.g.....', ta: 'x.........l.....', cl: '............h...' } });   // 虚无之眼：睁眼时的低语

/* ---- 团本：奥兹玛三条路 + 二阶段三处、希洛克、安徒恩（同一条路上的几张图用同一首） ---- */
const PAL_OZ = { li: 'brass', lv: 0.08, l2: 'vsolo', l2v: 0.06, wet: 1.4, bass: ['x..x..x.x..x..x.', 'sawbass', -12, 0.1], pad: ['choir', 0, 0.006, 16], dr: { k: 'x.....x.x.......', ta: 'x..l..x.x..l.h..', s: '....x.......x...', crash: 4 } };
mapSong('ozma_ruin', 'phr', 128, 47, '1 2 7 1', '6 2 7 5', '4 . . 4 5 . 4 . 3 . 5 . 1 . . - 6 . . 5 3 . 1 . 2 . 4 . 4 . . -', PAL_OZ);
mapSong('ozma_despair', 'min', 84, 49, '1 3 6 5', '4 6 2 5', '7 . . . 6 . 4 . 4 . . . 2 . . . 5 . . . 7 . 5 . 4 . . . 3 . . -', PAL_OZ, { li: 'vsolo', lv: 0.07, l2: 'strings1', l2v: 0.055, wet: 1.8, bass: ['x.......x.......', 'bass', -24, 0.15], dr: { ta: 'x.......l.......', gg: 'x...............', k: 'x..x............' } });
mapSong('ozma_terror', 'loc', 140, 46, '1 2 4 2', '6 4 2 5', '0 1 . 0 3 . 1 . 5 3 . 5 1 . . - 3 5 . 3 7 . 5 . 5 3 . 1 3 . . -', PAL_OZ, { li: 'synlead', lv: 0.05, chug: ['x.xx.xx.x.xx.xX.', -12, 0.05], dr: { k: 'x.xx.xx.x.xx.xx.', s: '....x.......x...', ta: 'l...............', crash: 2 } });
mapSong('ozma_p2_elerinon', 'har', 120, 50, '1 4 7 5', '6 4 2 5', '4 . 7 . 6 7 4 . 3 . 5 . 3 . . - 6 . 8 . 7 8 6 . 4 . 8 . 6 . . -', PAL_OZ, { li: 'organ', lv: 0.07, arp: ['0123', 1, 'clav', 0, 0.025] });
mapSong('ozma_p2_armis', 'des', 132, 48, '1 7 2 1', '4 2 6 7', '0 . 2 1 0 . 4 . 3 . 5 . 6 . . - 8 . 7 5 8 . 5 . 4 . 2 . 4 . . -', PAL_OZ, { l2: 'reed', l2v: 0.06 });
mapSong('ozma_p2_throne', 'phr', 98, 44, '1 6 2 1', '4 7 2 5', '0 . . . 4 . 7 . 7 . . 5 2 . . . 8 . . . 5 . 3 . 4 . . . 0 . . -', PAL_OZ, { wet: 1.7, pad: ['choir', 0, 0.009, 16], dr: { ta: 'x..x..l.x..x..hh', gg: 'x...............', k: 'x..x....x..x....', s: '............x...' } });
mapSong('raid_si_gate', 'min', 124, 47, '1 2 7 5', '6 4 2 5', '0 . . 2 4 . 3 . 1 . . 3 5 . . - 7 . . 6 4 . 2 . 3 2 1 . 4 . . -', PAL_SI, { li: 'horn', lv: 0.085, bass: ['x..x..x.x..x..x.', 'sawbass', -12, 0.1], dr: { k: 'x..x..x.x..x..x.', s: '....x.......x...', ta: 'l.......l.....hh' } });
mapSong('raid_si_mirror', 'hun', 100, 52, '1 6 2 5', '4 2 6 5', '7 . 4 . 6 7 . . 5 . 7 . 4 . . . 8 . 5 . 7 8 . . 6 . 4 . 1 . . -', PAL_SI, { li: 'celesta', lv: 0.1, l2: 'vsolo', l2v: 0.06 });
mapSong('raid_si_coffin', 'loc', 88, 45, '1 5 2 4', '6 2 4 5', '3 . . 4 . . 2 . 1 . . 4 . . . . 3 . . 5 . . 3 . 5 . 3 . - . . -', PAL_SI, { li: 'horn', lv: 0.085, l2: 'vsolo', l2v: 0.06, dr: { ta: 'x.....l.x...h...', gg: 'x...............', k: 'x..x....x..x....' } });
mapSong('raid_an_fog', 'min', 108, 45, '1 7 6 1', '4 6 7 5', '4 . 2 . 4 . . 5 6 . 4 . 3 . . - 5 . 4 . 2 . . 0 2 . 0 . - . . -', PAL_AN);
mapSong('raid_an_rock', 'phr', 136, 46, '1 2 1 7', '6 7 2 5', '7 5 4 . 7 . 4 . 5 3 1 . 5 . . - 7 5 4 . 9 . 7 . 8 5 3 . 6 . . -', PAL_AN, { li: 'synlead', lv: 0.05, chug: ['x.xxx.xxx.xxx.X.', -12, 0.05], dr: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', ta: 'l.......l.....hh', crash: 4 } });
mapSong('raid_an_flesh', 'loc', 96, 43, '1 4 2 5', '6 2 4 5', '4 . 2 . 0 . 2 . 3 . 5 . . . - . 5 . 3 . 1 . 3 . 4 . 6 . . . - -', PAL_AN, { li: 'reed', lv: 0.06, l2: 'vsolo', l2v: 0.06, am: { hb: 'x.g...x.x.g...x.' } });

/* ---- 深渊：把那个地区的招牌旋律放慢、沉到低处，配钟声和心跳 ---- */
const ABYSS_OF = { abyss_gf: ['lorien', 54], abyss_sky: ['lord_palace', 52], abyss_spine: ['second_spine', 47], abyss_forbidden: ['forbidden_land', 49], abyss_darkelf: ['darkcity_gate', 48], abyss_snow: ['ridge', 52], abyss_norsemar: ['fallen_bandits', 49], abyss_train: ['west_line', 50], abyss_timegate: ['iris_raid', 51], abyss_siroco: ['siroco_coffin', 45] };
for (const [id, [src, root]] of Object.entries(ABYSS_OF)) {
  const M0 = MAP_TUNE[src], A = M0.mel.split(' ').slice(0, 32).join(' ');
  mapSong(id, 'loc', 70 + Object.keys(ABYSS_OF).indexOf(id) * 2, root, '1 2 5 1', '6 2 4 5', A, { li: 'horn', lo: 0, lv: 0.1, l2: 'vsolo', l2o: 12, l2v: 0.055, wet: 1.8, bass: ['x..x..x.x.......', 'sawbass', -12, 0.1], pad: ['choiro', 0, 0.007, 16], am: { hb: 'x.g.....x.g.....' }, dr: { ta: 'x..x..l.x..x..hh', gg: 'x...............', s: '............x...' }, ex: [partBells(0.045)] });
}

/* ---- 选曲：地下城 → 曲名 ---- */
const mapTuneKey = id => MAP_TUNE[id] ? id
  : id.startsWith('ozma_') ? 'ozma_' + id.split('_')[1]
  : id.startsWith('raid_si_') ? 'raid_si_' + ({ law: 'gate', gate_l: 'gate', gate_r: 'gate', gate_duo: 'gate', day: 'gate', castle: 'gate', dawn: 'mirror', memory: 'mirror', mirror: 'mirror', mutant: 'mirror', phantom: 'mirror', forget: 'mirror' }[id.slice(8)] || 'coffin')
  : id.startsWith('raid_an_') ? 'raid_an_' + (/^(fog|quake|cannon)/.test(id.slice(8)) ? 'fog' : /^(heart|infect)/.test(id.slice(8)) ? 'flesh' : 'rock') : null;
const mapTrack = def => { const k = mapTuneKey(def.id); return k && SONGS['map_' + k] ? 'map_' + k : def.bgm || 'dungeon'; };
