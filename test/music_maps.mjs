// 每张图一首曲子（docs/SOUND.md）：选曲、旋律互不相同、小节数对得上、离线渲染量响度（不静音 / 不削波 / 各曲一样响）。VOL=1 打印要写进 MAP_VOL 的数；WAV=目录 导出试听文件；ONLY=图id 只测一首
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 960, height: 540 });
await page.goto(`${URL_BASE}?test&mobs=0`); await page.waitForFunction(() => window.__READY);
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } };
const only = process.env.ONLY;
const A = await page.evaluate(() => {
  const tr = {}, bt = {}; for (const id in DUNGEONS) { tr[id] = mapTrack(DUNGEONS[id]); bt[id] = bossTrack(DUNGEONS[id]); }
  return { tr, bt, raid: Object.keys(DUNGEONS).filter(id => DUNGEONS[id].raid), songs: Object.keys(SONGS), tune: Object.fromEntries(Object.entries(MAP_TUNE).map(([k, M]) => [k, { mel: M.mel, bar: M.bar, sc: M.sc, bpm: SONGS['map_' + k].bpm, n: SONGS['map_' + k].chords.length }])) };
});
// 1. 选曲：单人图一张一首；团本同一条路共用
const solo = Object.keys(A.tr).filter(id => !A.raid.includes(id)), by = {};
for (const id of Object.keys(A.tr)) { ok(A.songs.includes(A.tr[id]) && A.tr[id].startsWith('map_'), `${id} 没有自己的曲子（${A.tr[id]}）`); ok(A.songs.includes(A.bt[id]), `${id} 领主曲 ${A.bt[id]} 不存在`); }
for (const id of solo) (by[A.tr[id]] ??= []).push(id);
for (const [k, v] of Object.entries(by)) ok(v.length === 1, `${v.join('、')} 共用 ${k}`);
const bosses = new Set(solo.map(id => A.bt[id])); ok(bosses.size === solo.length, `单人图 ${solo.length} 张，领主曲只有 ${bosses.size} 首`);
// 2. 旋律：小节数对、音程走向互不相同
const iv = mel => { const N = mel.split(' ').filter(t => /^-?\d+/.test(t)).map(t => parseInt(t)); return N.slice(1).map((x, i) => x - N[i]); };
const shape = mel => { const L = []; for (const t of mel.split(' ')) /^-?\d+/.test(t) ? L.push([parseInt(t), 1]) : L.length && t === '.' && L[L.length - 1][1]++; return L.slice(1).map((x, i) => (x[0] - L[i][0]) + '/' + L[i][1]); };   // 音程 + 时值
const dist = (a, b) => { const D = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 0; j <= b.length; j++) D[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); return D[a.length][b.length] / Math.max(a.length, b.length); };
const keys = Object.keys(A.tune); let near = [];
for (const k of keys) { const T = A.tune[k], L = T.mel.split(' '); ok(L.length === 8 * T.bar / 2, `${k} 旋律 ${L.length} 个记号，应为 ${8 * T.bar / 2}`); const big = iv(T.mel).filter(x => Math.abs(x) > 8).length; ok(big <= 1, `${k} 有 ${big} 处超过八度的大跳`); }
for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) { const a = A.tune[keys[i]], b = A.tune[keys[j]]; if (keys[i].startsWith('abyss') || keys[j].startsWith('abyss')) continue; const d = dist(shape(a.mel), shape(b.mel)); if (d < 0.5) near.push([d.toFixed(2), keys[i], keys[j]]); }
ok(!near.length, '旋律太像：' + near.map(x => x.join(' ')).join('；'));
console.log(`曲子 ${keys.length} 首，地下城 ${Object.keys(A.tr).length} 张（单人 ${solo.length}），领主曲 ${new Set(Object.values(A.bt)).size} 首`);
// 3. 离线渲染
const render = (name, lv, sec, wav) => page.evaluate(async ([name, lv, sec, wav]) => {
  const sr = 24000, S = SONGS[name], sd = 60 / S.bpm / 4, c = new OfflineAudioContext(1, Math.ceil(sr * sec), sr), keep = { ctx: sfx.ctx, mus: sfx.mus, nb: sfx.noiseBuf, out: music.out, rev: music.rev, dist: music.dist, lv: music.lv };
  try {
    sfx.ctx = c; sfx.mus = sfx.g(0.6, c.destination); const n = sr * 2, b = c.createBuffer(1, n, sr), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; sfx.noiseBuf = b;
    const ir = c.createBuffer(1, sr * 2.2, sr), q = ir.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2);
    music.rev = c.createConvolver(); music.rev.buffer = ir; music.rev.connect(sfx.g(0.22, sfx.mus)); music.dist = c.createWaveShaper(); const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 512 - 1) * 4) * 0.8; music.dist.curve = cv;
    music.out = sfx.g(S.vol || 1, sfx.mus); const send = sfx.g(S.wet ?? 1, music.rev); music.out.connect(send); music.lv = lv;
    for (let s = 0; s * sd < sec - 1; s++) music.tick(S, s, 0.05 + s * sd, sd);
    const o = (await c.startRendering()).getChannelData(0);
    // 粗略按人耳加权：去掉 120Hz 以下，再算响度最高的 70% 段落
    let lp = 0, peak = 0; const W2 = Math.round(sr * 0.4), seg = []; let acc = 0, k = 0; const a = 1 - Math.exp(-2 * Math.PI * 120 / sr); for (let i = 0; i < o.length; i++) { lp += a * (o[i] - lp); const h = o[i] - lp; acc += h * h; peak = Math.max(peak, Math.abs(o[i])); if (++k === W2) { seg.push(Math.sqrt(acc / W2)); acc = k = 0; } }
    const L = seg.slice().sort((x, y) => y - x).slice(0, Math.ceil(seg.length * 0.7)), rms = Math.sqrt(L.reduce((x, y) => x + y * y, 0) / L.length);
    let out = null; if (wav) { const i16 = new Int16Array(o.length); for (let i = 0; i < o.length; i++) i16[i] = Math.max(-1, Math.min(1, o[i] * 1.6)) * 32767; const u = new Uint8Array(i16.buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); out = btoa(s); }
    return { rms, peak, quiet: seg.filter(x => x < 0.002).length / seg.length, wav: out, sr };
  } finally { sfx.ctx = keep.ctx; sfx.mus = keep.mus; sfx.noiseBuf = keep.nb; music.out = keep.out; music.rev = keep.rev; music.dist = keep.dist; music.lv = keep.lv; }
}, [name, lv, sec, wav]);
const REF = (await render('dungeon', 1, 16)).rms, vol = {}, wavDir = process.env.WAV; if (wavDir) fs.mkdirSync(wavDir, { recursive: true });
const saveWav = (f, r) => { const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); fs.writeFileSync(f, Buffer.concat([h, pcm])); };
const rows = [];
for (const k of keys) {
  if (only && !only.split(',').includes(k)) continue;
  const T = A.tune[k], sec = Math.min(34, T.n * T.bar * 60 / T.bpm / 4 + 1), r = await render('map_' + k, 1, sec, !!wavDir), calm = await render('map_' + k, 0, 12);
  if (wavDir) saveWav(`${wavDir}/${k}.wav`, r);
  const cur = await page.evaluate(k => SONGS['map_' + k].vol, k); vol[k] = +Math.max(0.4, Math.min(2.4, cur * REF / r.rms)).toFixed(2); rows.push({ k, bpm: T.bpm, sc: T.sc, rms: +r.rms.toFixed(4), calm: +calm.rms.toFixed(4), peak: +r.peak.toFixed(2) });
  ok(r.peak < 0.95, `${k} 峰值 ${r.peak.toFixed(2)}`); ok(r.quiet < 0.1, `${k} 有 ${Math.round(r.quiet * 100)}% 的时间没声`);
  if (!process.env.VOL) { ok(Math.abs(20 * Math.log10(r.rms / REF)) < 3, `${k} 响度差 ${(20 * Math.log10(r.rms / REF)).toFixed(1)} dB`); ok(calm.rms < r.rms * 0.97 && calm.rms > r.rms * 0.12, `${k} 没打起来时 ${calm.rms.toFixed(4)}，打起来 ${r.rms.toFixed(4)}`); }
}
console.table(rows);
if (process.env.VOL) console.log('VOL ' + JSON.stringify(vol));
const errs = logs.filter(l => l.type !== 'warning'); ok(!errs.length, '页面报错 ' + JSON.stringify(errs.slice(0, 4)));
await browser.close(); console.log(fail ? `失败 ${fail} 项` : '全部通过'); process.exit(fail ? 1 : 0);
