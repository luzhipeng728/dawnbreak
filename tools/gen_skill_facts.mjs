// 技能实测表：每个技能在测试房间里真放一次，量出段数、出手 / 能接 / 收招时间、有没有霸体 / 无敌 / 抓取 / 浮空 / 异常状态，写进 src/content/skill_facts.js（技能窗的标签和数值用它）。改了技能动作后重跑：node build.mjs --offline && node tools/gen_skill_facts.mjs [职业:转职,…|all] [--check]
import { launch, URL_BASE } from '../test/lib.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = ROOT + 'src/content/skill_facts.js';
const arg = process.argv.slice(2).filter(a => !a.startsWith('--')), CHECK = process.argv.includes('--check');

function pageInit() {
  game.paused = true; window.toastMsg = () => {};
  const p = game.player, A = window.M = {};
  A.step = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  A.seed = n => { let a = n >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const oh = game.onPlayerHit; game.onPlayerHit = function () { A.n++; return oh.apply(this, arguments); };
  A.setup = (cls, job) => {
    game.job = job || null; Object.assign((save.data.flags ??= {}), { awaken: true, awaken2: true, awaken3: true });
    if (job) try { onJobChange(p, job); } catch (e) { /* */ }
    const all = classSkills(cls, job);
    for (const id of all) { const S = SKILLS[id]; if (S) game.skillLv[id] = S.maxLv || (S.passive ? 1 : 10); }
    recalcStats(p); A.step(20);
    A.keys0 = new Set(Object.keys(p));
    A.base0 = Object.fromEntries(Object.keys(p).filter(k => p[k] === null || p[k] === undefined || typeof p[k] !== 'object' && typeof p[k] !== 'function').map(k => [k, p[k]]));
    return all.filter(id => SKILLS[id] && (SKILLS[id].act || SKILLS[id].instant) && !SKILLS[id].passive);
  };
  A.reset = () => {
    for (const k in input.virt) delete input.virt[k];
    input.buf.length = 0; input.dirHist.length = 0; input.down.clear(); input.runDir = 0;
    if (typeof clearAllSummons === 'function') clearAllSummons('facts');
    for (const e of ents) if (e !== p) e.remove = true;
    if (p.act) p.interrupt();
    game.timeStop = 0; game.cutin = null; game.timers.length = 0; A.step(1); projs.length = 0; groundFx.length = 0; fxList.length = 0;
    for (const k of Object.keys(p)) if (!A.keys0.has(k) && typeof p[k] !== 'function') delete p[k];
    for (const k in A.base0) p[k] = A.base0[k];
    Object.assign(p, { x: 500, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, superArmor: 0, hitstop: 0, dead: false, cool: {}, buffs: {}, charges: {}, bsCd: 0, stun: 0, grabbed: null, chasers: [] });
    p.mpMax = Math.max(p.mpMax, 99999); p.hp = p.hpMax; p.mp = p.mpMax; p.setState('idle'); resetCmb(p);
    for (let i = 0; i < game.skillBar.length; i++) game.skillBar[i] = null;
    A.step(2);
  };
  A.pre = ids => { for (const id of ids || []) { game.skillBar[13] = id; input.virt.s13 = 2; A.step(1); delete input.virt.s13; for (let i = 0; i < 300 && (p.st === 'act' || game.timeStop > 0); i++) A.step(1); A.step(6); game.skillBar[13] = null; } for (const e of ents) if (e !== p && !e.summon) e.remove = true; A.step(1); p.cool = {}; p.mp = p.mpMax; Object.assign(p, { x: 500, y: 100, vx: 0, vy: 0, face: 1 }); input.buf.length = 0; };
  A.run = (id, o) => {
    A.seed(0x5eed); A.reset(); A.pre(o.pre); const S = SKILLS[id];
    const m = spawnMonster('goblin', 500 + o.at, 100); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle');
    if (o.hp) p.hp = p.hpMax * o.hp;
    if (S.airOnly || o.air) { p.vz = 420; p.z = 1; p.setState('jump'); A.step(o.airDelay ?? 8); }
    if (typeof S.whenHit === 'function' ? S.whenHit(p) : S.whenHit) { p.setState('hit'); p.stun = 0.8; p.hurtT = game.t; }
    if (S.req && S.req(p) !== true) return null;
    game.skillBar[0] = id; const R = { hits: 0, first: 0, cancel: 0, end: 0, n: 0, sa: 0, inv: 0, grab: false, launch: false, down: false, st: new Set() }; let on = false, quiet = 0; A.n = 0;
    for (let f = 1; f <= 900; f++) {
      if (f === 1) input.virt.s0 = 2; else if (o.hold && f < o.hold * 60) input.virt.s0 = input.virt.s0 === 2 ? 2 : 1; else delete input.virt.s0;
      const h0 = A.n; step(1 / 60); const a = p.act, mine = p.st === 'act' && a && (a.skill === id || (S.morph && a.skill && SKILLS[a.skill] && SKILLS[a.skill].lvFrom === id));
      if (mine) { on = true; R.end = 0; R.n++; if (p.superArmor > 0 || a.superArmor === true) R.sa++; if (p.invul > 0) R.inv++; if (!R.cancel) { const at = skillCancelAt(a, SKILLS[a.skill]); if (at !== null && p.actT >= at) R.cancel = f; } } else if (on && !R.end) R.end = f;
      if (A.n > h0 && !R.first) R.first = f;
      if (m.st === 'held' || p.grabbed) R.grab = true;
      if (m.st === 'air' && m.z > 14) R.launch = true; if (m.st === 'down' && !R.launch) R.down = true;
      for (const k in m.status || {}) R.st.add(k);
      if (!on && f > 14 && !S.instant) return null;
      quiet = A.n > h0 ? 0 : quiet + 1; if ((R.end || S.instant) && quiet > 45) break;
    }
    R.hits = A.n; for (const k in input.virt) delete input.virt[k]; return R;
  };
  A.fact = (id, o) => {
    let best = null;
    for (const at of o.at ? [o.at, 70, 45, 130, 220, 320] : [70, 45, 130, 220, 320]) { const r = A.run(id, { ...o, at }); if (!r) { if (!best) continue; else break; } if (!best || (r.hits > 0 && !best.hits) || (r.hits > best.hits * 1.5 && best.at > 70)) best = { ...r, at }; if (best.hits && at >= 70) break; }
    if (!best) return null;
    const tag = (best.sa >= best.n * 0.5 ? 'S' : best.sa >= 5 ? 's' : '') + (best.inv >= best.n * 0.25 && best.inv >= 10 ? 'I' : '') + (best.grab ? 'G' : '') + (best.launch ? 'L' : best.down ? 'D' : '');
    return [tag, best.hits, best.first, best.cancel, best.end, [...best.st].sort().join(',')];
  };
}
const { browser, page, logs } = await launch({ width: 480, height: 270 });
page.setDefaultTimeout(0);
const ready = () => page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
await page.goto(URL_BASE + '?mute'); await ready();
let jobs = await page.evaluate(() => openClasses().flatMap(c => openJobs(c).map(j => c + ':' + j)));
const full = !arg[0] || arg[0] === 'all'; if (!full) jobs = arg[0].split(',');
const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8').replace(/^[\s\S]*?const SKILL_FACTS = /, '').replace(/;\s*$/, '')) : {}, res = full ? {} : { ...old }, seen = new Set(), miss = [];
for (const item of jobs) {
  const [cls, job] = item.split(':'), spec = (() => { try { return JSON.parse(fs.readFileSync(ROOT + 'docs/skills/' + cls + '.json', 'utf8')).skills; } catch { return {}; } })();
  await page.goto(URL_BASE + '?test&mute&cls=' + cls + '&mobs=0'); await ready(); await page.evaluate(pageInit);
  for (const id of await page.evaluate(({ cls, job }) => M.setup(cls, job), { cls, job })) {
    if (seen.has(id)) continue; seen.add(id);
    const sp = spec[id + '@' + job] || spec[id] || {}, o = { pre: sp.pre, at: sp.at, hp: sp.hp, air: sp.air, airDelay: sp.airDelay, hold: sp.input === 'hold' ? (sp.holdT || 1) : 0 };
    const r = await page.evaluate(({ id, o }) => { try { return M.fact(id, o); } catch (e) { return String(e && e.message); } }, { id, o });
    if (Array.isArray(r)) res[id] = r; else { miss.push(item + ' ' + id + (r ? ' ' + r : '')); seen.delete(id); }
  }
  console.log(item, Object.keys(res).length);
}
await browser.close();
const left = [...new Set(miss.map(x => x.split(' ')[1]))].filter(id => !res[id]);
if (left.length) console.log('没量到（放不出来或条件不满足）：' + left.join(' '));
if (CHECK) {   // 和现在的表比：标签不同，或时间差 3 帧以上
  const bad = Object.keys(res).filter(id => { const a = res[id], b = old[id]; return !b || a[0] !== b[0] || [2, 3, 4].some(i => Math.abs(a[i] - b[i]) > 3); });
  console.log(bad.length ? '✗ 有 ' + bad.length + ' 个技能和表不一样，重跑 node tools/gen_skill_facts.mjs：' + bad.slice(0, 20).join(' ') : '✓ 技能实测表是最新的'); process.exit(bad.length ? 1 : 0);
}
fs.writeFileSync(OUT, `/* =====================================================================
   技能实测表（自动生成，别手改：node build.mjs --offline && node tools/gen_skill_facts.mjs）
   在测试房间对着一只哥布林真放一次量出来的，不看说明文字：id: [标签, 段数, 出手帧, 打中后能接技能的帧, 收招帧, 异常状态]（60 帧 = 1 秒，从按下算）
   标签：S 全程（一半以上时间）霸体 / s 一小段霸体 / I 无敌 / G 抓取 / L 浮空 / D 击倒。霸体只算动作自己写的：刷图时放技能本来就不会被打断，这个标签说的是决斗里扛不扛打
   ===================================================================== */
const SKILL_FACTS = {
${Object.keys(res).sort().map(id => JSON.stringify(id) + ': ' + JSON.stringify(res[id])).join(',\n')}
};
`);
console.log('写好 ' + OUT + '：' + Object.keys(res).length + ' 个技能', logs.filter(l => l.type === 'pageerror').slice(0, 2).map(l => l.text.slice(0, 150)).join('|'));
