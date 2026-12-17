// 技能进化（docs/SKILL_EVO.md）：每个转职 6 招 × 2 种形态，每一种都真放一次，和没进化的比伤害 / 冷却 / 收招；再查点数、存档、决斗不生效、窗口能点。用法：node test/skill_evo.mjs [转职,转职|all] [--table]
import { launch, URL_BASE } from './lib.mjs';
import { pageInit } from './skill_probe.mjs';
import fs from 'node:fs';
const arg = process.argv.slice(2).filter(a => !a.startsWith('--')), TABLE = process.argv.includes('--table');
let nBad = 0, nAll = 0; const ok = (c, name) => { nAll++; if (!c) nBad++; console.log((c ? '✓ ' : '✗ ') + name); };
fs.mkdirSync('test/shots', { recursive: true });
let browser, page; const logs = [];
// 每个转职单独开一个浏览器：同一页反复载入 240 MB 的离线版会把内存吃光
const fresh = async q => { if (browser) await browser.close(); const L = await launch({ width: 1280, height: 720 }); ({ browser, page } = L); logs.push(L.logs); page.setDefaultTimeout(0); await page.goto(URL_BASE + q); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 }); };
await fresh('?mute');
const jobs = (await page.evaluate(() => openClasses().flatMap(c => openJobs(c).map(j => [c, j])))).filter(([, j]) => !arg[0] || arg[0] === 'all' || arg[0].split(',').includes(j));
const data = await page.evaluate(() => { const bad = []; for (const c of openClasses()) for (const j of openJobs(c)) { const L = SKILL_EVO[j]; if (!L || L.length !== 6) { bad.push(j + ' 不是 6 招'); continue; }
  const F = L.flatMap(id => [EVO_BY_ID[id][1], EVO_BY_ID[id][2]]); if (new Set(F.map(f => f.n)).size !== 12) bad.push(j + ' 形态重名'); for (const m of ['big', 'stack']) if (F.filter(f => f.mods.includes(m)).length > 3) bad.push(j + ' ' + m + ' 太多');
  for (const id of L) { const S = SKILLS[id]; if (!S || S.job !== j || S.passive || S.awaken || S.lvReq > 30) bad.push(id + ' 不是这个转职 30 级以内的主动技能'); if (EVO_BY_ID[id][1].mods.join() === EVO_BY_ID[id][2].mods.join()) bad.push(id + ' 两种形态一样'); } } return bad; });
ok(!data.length, `${jobs.length} 个转职各 6 招、每招两种不同的形态${data.length ? '：' + data.join('；') : ''}`);
const rows = [], bad = [];   // 精灵献祭：一部分伤害是在场的精灵打的，比例对不上，只看放不放得出来
for (const [cls, job] of jobs) {
  const spec = (() => { try { return JSON.parse(fs.readFileSync('docs/skills/' + cls + '.json', 'utf8')).skills; } catch { return {}; } })();
  await fresh('?test&mute&cls=' + cls + '&mobs=0'); await page.evaluate(pageInit);
  await page.evaluate(({ cls, job }) => { M.setup(cls, job); game.lvl = 70; game.player.crit = 0; save.data.evo = {}; }, { cls, job });
  for (const id of await page.evaluate(j => SKILL_EVO[j], job)) {
    const sp = spec[id + '@' + job] || spec[id] || {}, o = { pre: sp.pre, at: sp.at, hp: sp.hp, air: sp.air, airDelay: sp.airDelay, hold: sp.input === 'hold' ? (sp.holdT || 1) : 0 };
    const r = await page.evaluate(({ id, o }) => M.evoProbe(id, o), { id, o });
    if (!r) { bad.push(`${job} ${id} 放不出来`); continue; }
    for (const k of [1, 2]) {
      const b = r[0], e = r[k], m = e.mods, dmg = e.dmg / b.dmg, cd = e.cd / b.cd; rows.push({ 转职: job, 技能: r.name, 形态: e.n, 效果: m.join('+'), 伤害: +dmg.toFixed(2), 冷却: +cd.toFixed(2), 收招: `${b.end}→${e.end}`, 次数: e.ch, 打中: `${b.foes}→${e.foes}` });
      const t = `${job} ${r.name}「${e.n}」`;
      if (e.err) bad.push(t + ' 报错 ' + e.err);
      if (!(b.dmg > 0)) { bad.push(t + ' 没进化时就没伤害，量不了'); continue; }
      const multi = r.charges, want = id === 'sm_sacrifice' ? [0.4, 3.4] : m.includes('big') ? [1.5, 3.4] : m.includes('stack') ? (multi ? [0.8, 1.4] : [0.45, 0.85]) : [m.includes('swift') ? 0.85 : 0.93, m.includes('splash') || m.includes('gather') ? 3.3 : 2.6];
      if (dmg < want[0] || dmg > want[1]) bad.push(`${t} 伤害 ×${dmg.toFixed(2)}，应该在 ${want.join('~')}`);
      if (m.includes('stack') ? e.ch < 1 || cd > 0.85 && !multi : m.includes('big') ? Math.abs(cd - 1.8) > 0.1 : cd > 1.02) bad.push(`${t} 冷却 ×${cd.toFixed(2)} 剩 ${e.ch} 次`);
      if (m.includes('swift') && e.end > b.end) bad.push(`${t} 收招没变快 ${b.end}→${e.end}`);
    }
  }
}
if (TABLE) console.table(rows);
ok(!bad.length, `${rows.length} 种形态都放得出来，伤害和冷却符合说明${bad.length ? '：\n  ' + bad.join('\n  ') : ''}`);
// 充能形态（献祭要有别的精灵、能"再按一次"的第二下是引爆，这两类不测）：连放两次，第二次要打出差不多的伤害（召唤上限、动作互顶会让第二次白放）。靶子和人每次都放回原位
if (!arg[0] || arg[0] === 'all' || arg.includes('double')) {
  const weak = [];
  for (const [cls, job] of jobs) {
    const spec = (() => { try { return JSON.parse(fs.readFileSync('docs/skills/' + cls + '.json', 'utf8')).skills; } catch { return {}; } })();
    await fresh('?test&mute&cls=' + cls + '&mobs=0'); await page.evaluate(pageInit); await page.evaluate(({ cls, job }) => { M.setup(cls, job); game.lvl = 70; }, { cls, job });
    for (const [id, k] of await page.evaluate(j => SKILL_EVO[j].filter(id => id !== 'sm_sacrifice' && !SKILLS[id].recast).flatMap(id => [1, 2].filter(k => EVO_BY_ID[id][k].mods.includes('stack')).map(k => [id, k])), job)) {
      const sp = spec[id + '@' + job] || spec[id] || {}, o = { pre: sp.pre, at: sp.at, hp: sp.hp, air: sp.air, airDelay: sp.airDelay, hold: sp.input === 'hold' ? (sp.holdT || 1) : 0 };
      const r = await page.evaluate(({ id, k, o }) => [1, 2].map(n => M.evoTwice(id, k, o, n)), { id, k, o }); if (r[1] < r[0] * 1.6) weak.push(`${job} ${id} 一次 ${Math.round(r[0])} 两次 ${Math.round(r[1])}`);
    }
  }
  ok(!weak.length, `充能形态连放两次，第二次也打满${weak.length ? '：\n  ' + weak.join('\n  ') : ''}`);
}
// 形态只管自己那一招
await fresh('?test&mute&cls=mage&mobs=0'); await page.evaluate(pageInit);
const S1 = await page.evaluate(() => {
  const R = {}, p = game.player; M.setup('mage', 'summoner'); game.lvl = 70; Object.defineProperty(p, 'crit', { get: () => -9, set() { }, configurable: true, enumerable: true });
  const foe1 = (dx, dy = 0) => { const m = spawnMonster('goblin', p.x + dx, p.y + dy); Object.assign(m, { control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle'); return m; };
  const cast = id => { game.skillBar[0] = id; p.cool = {}; p.mp = p.mpMax; input.virt.s0 = 2; M.step(1); delete input.virt.s0; for (let i = 0; i < 90 && (p.st === 'act' || i < 5); i++) M.step(1); };
  const poke = m => { const h = m.hp; p.x = m.x - 45; p.y = m.y; p.face = 1; const ss = summonsOf(p); for (const s of ss) { s.act = null; s.aiCd = 9; s.acd = s.acd.map(() => 9); } input.virt.attack = 2; M.step(1); delete input.virt.attack; M.step(16); return Math.round(h - m.hp); };
  const run = k => { M.seed(3); M.reset(); save.data.evo = k ? { sm_kuruta: k } : {}; const m = foe1(60); cast('sm_kuruta'); M.step(60); const s = summonsOf(p)[0]; const i = ents.indexOf(s); ents.splice(i, 1); ents.push(s); if (p.act) p.endAct(); m.x = 900; m.vx = 0; s.warp(100, 100); return [poke(m), s && s._evo && s._evo.f.n]; };
  R.base = run(0); R.evo = run(2); R.live = summonsOf(p)[0]._evo.f.n; evoChoose('sm_kuruta', 1); R.live1 = summonsOf(p)[0]._evo.f.n; evoChoose('sm_kuruta', 1); R.live0 = summonsOf(p)[0]._evo;
  // 换房间清掉脚本以后，常驻召唤物的溅射还在
  M.seed(5); M.reset(); save.data.evo = { sm_kuruta: 2 }; const a = foe1(60), b = foe1(120, 10); cast('sm_kuruta'); M.step(40); fxList.length = 0; M.step(30); const s = summonsOf(p)[0], ev = s._evo, hb = b.hp; evoCur = ev; applyHit(s, a, { dmg: 5, sure: true }, {}); evoCur = undefined; const d0 = hb - b.hp; s.control = null; M.step(40); R.splash = [Math.round(d0), b.hp < hb - d0];
  return R; });
ok(S1.base[0] > 0 && Math.abs(S1.evo[0] / S1.base[0] - 1) < 0.15 && S1.evo[1] === '震慑', `场上有进化过的召唤物，普攻不吃它的形态（${S1.base[0]} / ${S1.evo[0]}）`);
ok(S1.live === '震慑' && S1.live1 === '狂怒' && S1.live0 === null, '换形态：在场的契约兽立刻跟着换，取消就没了');
ok(S1.splash[1], '换房间以后，常驻召唤物的溅射还在');
await fresh('?test&mute&cls=sword&mobs=0'); await page.evaluate(pageInit);
const S2 = await page.evaluate(() => {
  const R = {}, p = game.player; M.setup('sword', 'blade'); game.lvl = 70; M.reset(); save.data.evo = {}; evoChoose('iai', 2);
  const cast = () => { game.skillBar[0] = 'iai'; input.virt.s0 = 2; M.step(1); delete input.virt.s0; M.step(70); };
  cast(); const cd0 = skillCdMax(p, SKILLS.iai); evoChoose('iai', 2); R.off = [p.cool.iai, skillCdMax(p, SKILLS.iai)]; evoChoose('iai', 2); R.on = [p.charges.iai.n, p.cool.iai / cd0]; M.step(Math.ceil(p.cool.iai * 60) + 3); R.back = p.charges.iai.n; M.step(Math.ceil(cd0 * 60) + 3); R.full = p.charges.iai.n;
  // 护身和别的减伤一起：不会减到打不动
  const m = spawnMonster('goblin', p.x + 60, p.y); m.control = null; const hit = () => { p.invul = 0; p.hp = p.hpMax = 1e7; applyHit(m, p, { dmg: 1, sure: true }, {}); return p.hpMax - p.hp; }; M.seed(1); const h0 = hit(); p.buffs.zz = { t: 9, taken: -0.75 }; M.seed(1); const h1 = hit(); p.evoGuardT = game.t + 1; M.seed(1); const h2 = hit(); R.guard = [h0, h1, h2].map(Math.round);
  game.skillLv.iai = 1; save.data.evo.iai = 1; delete save.data.evoSeen; R.dot = evoDot(); menus.skTab = 'evo'; menus.open('skills'); R.dot2 = evoDot(); menus.close('skills'); resetSkills(); R.reset = evoPick('iai'); return R; });
ok(S2.off[0] > S2.off[1] * 0.7 && S2.on[0] === 0 && S2.on[1] > 0.7 && S2.back === 1 && S2.full === 2, `点掉再点回充能形态，冷却照样算，之后照常补满（${JSON.stringify(S2)}）`);
ok(S2.guard[2] > S2.guard[1] * 0.6 && S2.guard[2] < S2.guard[1] * 0.7, '护身单独相乘，不会叠到打不动');
ok(S2.dot && !S2.dot2 && S2.reset === 0, '红点看过就灭；重置后没学的技能不占进化点');
// 点数、取消、存档
await fresh('?test&mute&cls=sword&mobs=0&fresh');
const P = await page.evaluate(() => {
  game.job = 'blade'; onJobChange(game.player, 'blade'); for (const id of SKILL_EVO.blade) game.skillLv[id] = 5; save.data.evo = {}; const R = {};
  R.pts = [29, 30, 45, 46, 62, 70].map(l => evoPoints(l)); game.lvl = 29; R.no = evoChoose('rise', 1); game.lvl = 30; R.one = evoChoose('rise', 1); R.two = evoChoose('iai', 2); R.swap = evoChoose('rise', 2) && evoPick('rise'); R.off = evoChoose('rise', 2) && evoPick('rise');
  game.lvl = 70; for (const id of SKILL_EVO.blade) evoChoose(id, 1); R.used = evoUsed(); R.left = evoLeft(); game.skillLv.phantom = 0; delete save.data.evo.phantom; R.unl = evoChoose('phantom', 1);
  const p = game.player; R.form = !!evoFormOf(p, 'rise'); game.pvp = true; R.pvp = evoFormOf(p, 'rise'); R.pvpCh = chargeMax(p, 'iai'); game.pvp = false; return R; });
ok(P.pts.join() === '0,1,2,3,5,5', `进化点：30 / 38 / 46 / 54 / 62 级各 1 点（${P.pts}）`);
ok(!P.no && P.one && !P.two && P.swap === 2 && P.off === 0, '点数不够选不了；能换另一种；再点一次取消');
ok(P.used === 5 && P.left === 0 && !P.unl, '满级 5 点、6 招选 5 招；没学的技能选不了');
ok(P.form && P.pvp === null && P.pvpCh === 0, '决斗场里不生效');
// 窗口
await page.evaluate(() => { game.lvl = 50; save.data.evo = {}; for (const id of SKILL_EVO.blade) game.skillLv[id] = 5; menus.skTab = 'evo'; menus.open('skills'); });
await page.waitForSelector('.evrow'); const n = await page.locator('.evrow').count(); await page.click('[data-evo="rise:1"]'); await page.click('[data-evo="iai:2"]');
await page.waitForTimeout(250); await page.screenshot({ path: 'test/shots/skill_evo_win.png' });
const W = await page.evaluate(() => ({ e: { ...save.data.evo }, on: document.querySelectorAll('.evc.on').length, over: [...document.querySelectorAll('.evc')].filter(x => x.scrollWidth > x.clientWidth + 1).length }));
ok(n === 6 && W.on === 2 && W.e.rise === 1 && W.e.iai === 2 && !W.over, `窗口：6 行、点卡片选中、文字没溢出（${JSON.stringify(W)}）`);
await page.evaluate(() => { menus.close('skills'); game.lvl = 70; });
const errs = [...logs.flat().filter(l => l.type === 'pageerror' || l.type === 'error').map(l => l.text), ...await page.evaluate(() => frameErrs.map(e => e.where + ': ' + e.msg))]; ok(!errs.length, `页面没有报错${errs.length ? '：' + errs.slice(0, 3).join(' | ').slice(0, 600) : ''}`);
await browser.close(); console.log(`skill_evo: ${nAll - nBad}/${nAll}`); process.exit(nBad ? 1 : 0);
