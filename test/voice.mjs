// 怪的叫声 / 台词 / 环境声（docs/SOUND.md）：录音包能解码、每种怪都有嗓子、每种嗓子四种状态和每个打击 / 界面音效离线渲染不静音不爆音、台词不超长、实战里真的会叫会说、死一片不会炸耳朵。PNG=目录 出频谱图
import fs from 'node:fs';
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 960, height: 540 });
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('✗', m); } };
await page.goto(`${URL_BASE}?test&mobs=0`); await page.waitForFunction(() => window.__READY);
const P = await page.evaluate(async () => { await sfxBank.all(); const end = {}, odd = []; for (const n in sfxBank.def) { const D = sfxBank.def[n]; end[D.pack] = Math.max(end[D.pack] || 0, ...D.v.map(([a, d]) => a + d)); D.v.forEach(([a, d], i) => { const b = sfxBank.buf[D.pack], x = b.getChannelData(0), r = b.sampleRate, s = Math.round((a + sfxBank.shift[D.pack]) * r), pk = (p, q) => { let m = 0; for (let j = Math.max(0, p); j < q; j++) m = Math.max(m, Math.abs(x[j])); return m; }, all = pk(s, s + d * r), pre = pk(s - Math.floor(0.04 * r), s - Math.floor(0.015 * r)); if (all < 0.08 || pre > 0.03) odd.push(`${n}.${i + 1} 峰值 ${all.toFixed(2)} 前面的空档 ${pre.toFixed(3)}`); }); } return { odd, L: Object.keys(SFX_SRC).map(k => ({ k, sec: sfxBank.buf[k]?.duration, shift: sfxBank.shift[k], end: end[k] })) }; });
console.log('录音包', JSON.stringify(P.L)); ok(!P.odd.length, '这些变体没声音，或起点切错了 ' + P.odd.slice(0, 8)); for (const x of P.L) ok(x.sec >= x.end + x.shift && x.shift >= 0 && x.shift < 0.1, `录音包 ${x.k} 对不上目录 ${JSON.stringify(x)}`);
const A = await page.evaluate(() => {
  const VOX_FAM = {}, AMB_SND = {}; for (const n in sfxBank.def) { const m = n.match(/^([a-z]+)_([ashd])$/); if (m && sfxBank.def[n].pack === 'world') (VOX_FAM[m[1]] ??= {})[m[2]] = 1; else if (n.startsWith('amb_')) AMB_SND[n.slice(4)] = 1; }
  const by = {}, no = [], bad = [], used = new Set(); for (const k in MON) { const V = voxOf(k); if (V) { (by[V.fam] ??= []).push(k); used.add(V.fam); if (!VOX_FAM[V.fam]) bad.push(k); } else no.push(k); }
  const unknown = Object.keys(MON_LINES).filter(k => k[0] === '@' ? !VOX_FAM[k.slice(1)] : !MON[k]), long = []; for (const k in MON_LINES) for (const st in MON_LINES[k]) for (const s of MON_LINES[k][st]) if ([...s].length > 18) long.push(s);
  const DK = new Set(); for (const id in DUNGEONS) { const D = DUNGEONS[id]; if (D.raid) continue; for (const m of D.mobs || []) DK.add(m[0]); } const mute = [...DK].filter(k => voxOf(k) && !monVoice.lineOf({ kind: k }, 'a'));
  const pit = {}; for (const f in by) pit[f] = new Set(by[f].map(k => voxOf(k).pitch.toFixed(3))).size / by[f].length;
  return { n: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length])), no: no.filter(k => !MON[k].msObj && !/^(ms|mt|rr|rmObj|pw|abyss|bm|wc)/.test(k)), bad, unknown, long, mute, own: Object.keys(MON_LINES).filter(k => k[0] !== '@').length, lines: Object.values(MON_LINES).flatMap(L => Object.values(L).flat()).length, pit, fams: Object.keys(VOX_FAM), half: Object.keys(VOX_FAM).filter(f => Object.keys(VOX_FAM[f]).length < 4), noRef: Object.keys(VOX_FAM).filter(f => !VOX_REF[f]), themes: Object.keys(AMB_OF).filter(t => !THEMES[t] && t !== 'frozenWoods'), amb: Object.keys(AMB_SND), noAmb: [...new Set(Object.values(DUNGEONS).map(d => d.theme))].filter(t => t && !AMB_OF[t] && !t.startsWith('abyss')), badAmb: Object.values(AMB_OF).flat().filter(k => !AMB_SND[k]) };
});
console.log('嗓子', JSON.stringify(A.n)); console.log(`台词 ${A.lines} 句，${A.own} 种怪有自己的`); console.log('不出声的', A.no.join(' '));
ok(!A.bad.length, '没有这种嗓子 ' + A.bad); ok(!A.half.length, '嗓子缺状态 ' + A.half); ok(!A.noRef.length, '嗓子没有参照身高 ' + A.noRef); ok(!A.unknown.length, '台词写给了不存在的怪 ' + A.unknown); ok(!A.long.length, '台词太长 ' + A.long); ok(!A.mute.length, '没有照面台词 ' + A.mute); ok(!A.themes.length, '环境声写给了不存在的主题 ' + A.themes); ok(!A.noAmb.length, '没有环境声的主题 ' + A.noAmb); ok(!A.badAmb.length, '没有这种环境声 ' + A.badAmb);
for (const f of A.fams) ok(A.n[f], `嗓子 ${f} 没有怪用`);
// 离线渲染：返回峰值 / 响度 / 重心频率 / 长度
const render = (kind, a, b) => page.evaluate(async ([kind, a, b]) => {
  const sr = 24000, c = new OfflineAudioContext(1, sr * 4, sr), keep = { ctx: sfx.ctx, master: sfx.master, bus: sfx.bus, vb: vox.bus }, ok0 = Object.getOwnPropertyDescriptor(sfx, 'ok');
  try {
    sfx.ctx = c; sfx.master = sfx.g(0.85, c.destination); sfx.bus = sfx.g(0.9, sfx.master); vox.bus = null; vox.voices = sfx.voices = 0; sfx.lastHit = -1; for (const n in sfxBank.def) sfxBank.def[n].t = -9; Object.defineProperty(sfx, 'ok', { value: true, configurable: true });
    if (kind === 'cry') vox.cry(a, b); else if (kind === 'amb') amb.play(a, 0); else if (kind === 'hit') sfx.hit(a); else sfx.smp(a, 1, { jit: 0 });
    const o = (await c.startRendering()).getChannelData(0); let peak = 0, e = 0, last = 0; for (let i = 0; i < o.length; i++) { const v = Math.abs(o[i]); peak = Math.max(peak, v); e += v * v; if (v > 0.01) last = i; }
    const N = 1024, mag = new Float64Array(N / 2); let cen = 0, tot = 0; const cols = [];
    for (let p = 0; p + N < Math.max(last, N * 2); p += 512) { const col = []; for (let k = 0; k < 96; k++) { const f = 60 * Math.pow(150, k / 96), w = 2 * Math.PI * f / sr; let re = 0, im = 0; for (let i = 0; i < N; i += 1) { const x = o[p + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)); re += x * Math.cos(w * i); im += x * Math.sin(w * i); } const m = Math.hypot(re, im) / N; col.push(m); cen += m * f; tot += m; } cols.push(col); }
    return { peak, loud: Math.sqrt(e / Math.max(1, last)), len: last / sr, cen: cen / (tot || 1), cols };
  } finally { Object.defineProperty(sfx, 'ok', ok0); sfx.ctx = keep.ctx; sfx.master = keep.master; sfx.bus = keep.bus; vox.bus = keep.vb; vox.voices = sfx.voices = 0; }
}, [kind, a, b]);
const ref = await render('hit', 'slash'); console.log('参照：砍中一下', JSON.stringify({ peak: +ref.peak.toFixed(2), loud: +ref.loud.toFixed(3), len: +ref.len.toFixed(2) }));
const rows = [], pics = {};
for (const f of A.fams) { const r = { 嗓子: f }; for (const st of ['a', 's', 'h', 'd']) { const x = await render('cry', f, st); pics[f + '.' + st] = x.cols; r[st] = `${x.peak.toFixed(2)} ${x.len.toFixed(2)}s ${Math.round(x.cen)}`; ok(x.peak > 0.025, `${f}.${st} 太轻 ${x.peak.toFixed(3)}`); ok(x.peak < 0.62, `${f}.${st} 太响 ${x.peak.toFixed(2)}`); ok(x.len < 2.6, `${f}.${st} 太长 ${x.len.toFixed(2)}`); } rows.push(r); }
console.table(rows);
const ar = []; for (const k of A.amb) { const x = await render('amb', k); pics['~' + k] = x.cols; ar.push({ 环境声: k, peak: +x.peak.toFixed(3), len: +x.len.toFixed(2), cen: Math.round(x.cen) }); ok(x.peak > 0.006, `环境声 ${k} 听不见 ${x.peak.toFixed(4)}`); ok(x.peak < 0.3, `环境声 ${k} 太响 ${x.peak.toFixed(2)}`); }
console.table(ar);
const br = []; for (const k of await page.evaluate(() => Object.keys(sfxBank.def).filter(n => sfxBank.def[n].pack === 'battle'))) { const x = await render('smp', k); pics['#' + k] = x.cols; br.push({ 音效: k, peak: +x.peak.toFixed(3), len: +x.len.toFixed(2), cen: Math.round(x.cen) }); ok(x.peak > 0.015, `音效 ${k} 听不见 ${x.peak.toFixed(4)}`); ok(x.peak < 1.2, `音效 ${k} 爆音 ${x.peak.toFixed(2)}`); ok(x.len < 3.2, `音效 ${k} 太长 ${x.len.toFixed(2)}`); }
console.table(br);
if (process.env.PNG) {
  fs.mkdirSync(process.env.PNG, { recursive: true }); const keys = Object.keys(pics);
  for (let n = 0; n * 40 < keys.length; n++) { const b64 = await page.evaluate(L => { const W0 = 170, H0 = 110, C = document.createElement('canvas'); C.width = W0 * 8; C.height = H0 * Math.ceil(L.length / 8); const g = C.getContext('2d'); g.fillStyle = '#101018'; g.fillRect(0, 0, C.width, C.height); L.forEach(([k, cols], i) => { const X = (i % 8) * W0, Y = Math.floor(i / 8) * H0; let mx = 1e-9; for (const c of cols) for (const v of c) mx = Math.max(mx, v); cols.slice(0, 80).forEach((c, x) => c.forEach((v, y) => { const q = Math.max(0, 1 + Math.log10(v / mx + 1e-6) / 2.4); g.fillStyle = `hsl(${260 - q * 220},90%,${Math.round(q * 60)}%)`; g.fillRect(X + 2 + x * 2, Y + H0 - 2 - y, 2, 1); })); g.fillStyle = '#fff'; g.font = '11px sans-serif'; g.fillText(k, X + 4, Y + 11); }); return C.toDataURL('image/png').split(',')[1]; }, keys.slice(n * 40, n * 40 + 40).map(k => [k, pics[k]])); fs.writeFileSync(`${process.env.PNG}/vox${n}.png`, Buffer.from(b64, 'base64')); }
}
// 该闭嘴的时候闭嘴：伪装的怪、领主的分身、音量 0；该出声的时候不被挤掉：一直挨打也听得到出招
await page.mouse.click(300, 200);
const C = await page.evaluate(async () => {
  const w = s => new Promise(r => setTimeout(r, s * 1000)), L = [], c0 = monVoice.cry, s0 = monVoice.say, p = game.player, out = {}; p.invul = 1e9;
  monVoice.cry = function (m, st, ...a) { const r = c0.call(this, m, st, ...a); if (r) L.push([m, st]); return r; }; monVoice.say = function (m, st, f) { const r = s0.call(this, m, st, f); if (r) L.push([m, 'say']); return r; };
  const kill = () => { for (const m of ents.filter(e => e.team === 'e')) m.remove = true; }, has = (m, st) => L.filter(x => x[0] === m && (!st || x[1] === st)).length;
  const dk = Object.keys(MON_IDENTITY).find(k => (MON_IDENTITY[k].traits || []).some(t => /disg/i.test(t.use || t[0] || ''))) || 'zombie', d = spawnMonster(dk, p.x + 200, 60, { lvl: 5 }); d.control = null; if (!d.msDisg) d.msDisg = {}; await w(1); monVoice.say(d, 'a', true); out.disg = has(d); out.heat = music.heat; kill(); await w(0.2);
  const sh = Object.keys(MON).filter(k => MON[k].msShadeOf); out.shadeVoice = sh.filter(k => { const a = voxOf(k), b = voxOf(MON[k].msShadeOf); return a.fam !== b.fam || a.pitch !== b.pitch; });
  const real = spawnMonster(MON[sh[0]].msShadeOf, p.x + 150, 60, { lvl: 5 }), fk = spawnMonster(sh[0], p.x + 260, 60, { lvl: 5 }); real.control = fk.control = null; await w(0.4); out.fakeSay = [monVoice.say(real, 's', true), monVoice.say(fk, 's', true)]; kill(); await w(0.2);
  const g = spawnMonster('goblin', p.x + 120, 60, { lvl: 5 }); g.control = null; await w(0.3); let acts = 0; for (let i = 0; i < 24; i++) { g.hp -= 1; g.hpMax = Math.max(g.hpMax, 500); if (i % 8 === 4) { g.doAct({ name: 'attack', clip: 'attack', dur: 0.6, sig: true, events: [] }); acts++; } await w(0.1); if (i % 8 === 7 && g.act) g.endAct(); g.hp = Math.max(g.hp, 50); } out.acts = acts; out.actCry = has(g, 's'); kill();
  const g2 = spawnMonster('goblinCoward', p.x + 120, 60, { lvl: 9 }); g2.control = null; await w(0.5); const h0 = has(g2, 'h'); cowardDrop(g2); await w(0.2); out.drop = has(g2, 'h') - h0; kill();
  const v0 = uiPref('voice'); setPref('voice', 0); out.mute = vox.cry('goblin', 'a'); setPref('voice', v0); monVoice.cry = c0; monVoice.say = s0; return out;
});
console.log('规矩', JSON.stringify(C));
ok(C.disg === 0, `伪装的怪出声 ${C.disg} 次`); ok(!C.shadeVoice.length, '分身的嗓子和真身不一样 ' + C.shadeVoice); ok(!C.fakeSay.some(Boolean), '有分身时开口会露馅'); ok(C.actCry === C.acts, `一直挨打时出招只叫了 ${C.actCry}/${C.acts}`); ok(C.drop === 0, '掉级被当成挨打'); ok(C.mute === false, '音量 0 还在出声');
// 实战：进图打一间房，真的有叫声、有台词、曲子换成这张图的、清完房鼓停
await page.goto(`${URL_BASE}?dungeon=lorien&lv=6&cls=sword&fresh&god`); await page.waitForFunction(() => window.__READY && game.dungeon && game.room); await page.mouse.click(300, 200);
const B = await page.evaluate(async () => {
  await sfxBank.all(); const w = s => new Promise(r => setTimeout(r, s * 1000)), out = { song: music.cur, seen: [] }; const g0 = spawnMonster('goblin', game.player.x + 150, 60, { lvl: 1 }); await w(2.5); out.heat1 = music.heat; out.n1 = ents.filter(e => e.team === 'e' && !e.dead && !rrProp(e)).length; out.say1 = monVoice.stats.say; out.alert = monVoice.stats.a;
  let maxB = 0; for (let i = 0; i < 60; i++) { const L = ents.filter(e => e.team === 'e' && !e.dead && !rrProp(e) && e.invul <= 0); for (const m of L.slice(0, 4)) applyHit(game.player, m, { dmg: 0.05, stun: 0.2, knock: 10, hs: 0 }); maxB = Math.max(maxB, fxList.filter(f => f.bubble && f.t < f.dur).length); for (const f of fxList) if (f.bubble && !out.seen.includes(f.bubble)) out.seen.push(f.bubble); await w(0.06); }
  out.hurt = monVoice.stats.h; for (let i = 0; i < 7; i++) spawnMonster('goblin', game.player.x + 60 + i * 20, 60, { lvl: 1 }); await w(0.8); const d0 = monVoice.stats.d; for (const m of ents.filter(e => e.team === 'e' && !e.dead && !rrProp(e))) killEnt(m, game.player, {}); await w(0.3); out.dieN = monVoice.stats.d - d0; await w(1.5); out.heat2 = music.heat; out.maxB = maxB; out.amb = amb.n; out.errs = (window.__ERRS || []).slice(0, 3); return out;
});
console.log('实战', JSON.stringify(B));
ok(B.song === 'map_lorien', '洛兰的曲子 ' + B.song); ok(B.n1 > 0 && B.heat1 === 1, `有怪时 heat=${B.heat1}`); ok(B.heat2 === 0, `清完房 heat=${B.heat2}`); ok(B.alert > 0, '照面没叫'); ok(B.say1 > 0, '照面没说话'); ok(B.hurt > 3, `挨打叫声 ${B.hurt}`); ok(B.dieN >= 1 && B.dieN <= 3, `一起死时叫了 ${B.dieN} 声`); ok(B.maxB <= 2, `同时 ${B.maxB} 个气泡`);
const errs = logs.filter(l => l.type !== 'warning'); ok(!errs.length, '页面报错 ' + JSON.stringify(errs.slice(0, 4)));
await browser.close(); console.log(fail ? `失败 ${fail} 项` : '全部通过'); process.exit(fail ? 1 : 0);
