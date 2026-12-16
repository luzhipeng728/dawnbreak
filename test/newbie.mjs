// 新手头半小时：curve 从 1 级新号按主线一张张打，记下每一步的等级 / 用时 / 死亡 / 喝药，对比"什么都不会"和"照着做"
// 用法：node test/newbie.mjs play [职业]                        真按键盘走一遍：建角色 → 开场小剧情 → 第一个任务 → 第一张图，截图存 test/shots/newbie
//       node test/newbie.mjs check                              逐项检查：开场 / 说明 / 菜单 / 自动学技能 / 好装备卡片 / 情境提示
//       node test/newbie.mjs touch                              手机上的开场 / 提示 / 卡片：不压虚拟按键、该亮的键会亮
//       node test/newbie.mjs curve [职业,职业] [到几级=15]      （离线版，逻辑一步步推，几十秒一个职业；超过 15 级时只跑"照着做"，到级自动转职 / 觉醒）
import { launch, URL_BASE } from './lib.mjs';
import fs from 'node:fs';
const part = process.argv[2] || 'play', classes = (process.argv[3] || 'sword,gun,mage,fighter,priest').split(','), upTo = +(process.argv[4] || 15);
if (part === 'curve') for (const cls of classes) for (const pol of [{ n: '什么都不会（不加点、不换装备）', learn: 0, gear: 0 }, { n: '照着做（加点、穿更好的）', learn: 1, gear: 1 }].slice(upTo > 15 ? 1 : 0)) {
  const { browser, page, logs } = await launch({ width: 640, height: 360 });
  await page.goto(`${URL_BASE}?town&mute&fresh&cls=${cls}`); await page.waitForFunction(() => window.__READY && world, null, { timeout: 60000 });
  const r = await page.evaluate(async ({ pol, upTo }) => {
    if (pol.up) Object.assign(MID_UP, pol.up); game.paused = true; menus.closeAll && menus.closeAll(); bot.on = true; const d = save.data, rows = []; let total = 0, lastLv = game.lvl; const lvAt = {};
    const tidy = () => { if (pol.learn) { const A = [[21, 'awaken'], [26, 'awaken2'], [30, 'awaken3']]; if (game.lvl >= 15 && !game.job) { const j = Object.keys(CLASSES[game.player.cls].jobs).find(id => CLASSES[game.player.cls].jobs[id].ready !== false); game.job = d.job = j; onJobChange(game.player, j); } for (const [l, f] of A) if (game.lvl >= l) d.flags[f] = true; if (game.sp > 0) skillAutoLearn(true);
        // 技能栏满了：把等级低的换成新学的（正常人也这么摆）
        const on = id => SKILLS[id] && !SKILLS[id].passive && hasSkill(game.player, id), all = Object.keys(game.skillLv).filter(on).sort((a, b) => (SKILLS[b].lvReq || 1) - (SKILLS[a].lvReq || 1)).slice(0, SKILL_SLOTS); if (all.length >= SKILL_SLOTS - 1) all.forEach((id, i) => { game.skillBar[i] = id; }); } if (pol.gear) for (const it of [...inv.items || []]) if (it && it.kind === 'equip') { const c = equipCompare(it); if (c && c.v === 'up') inv.wear(it); } };
    // 记下每只怪活了几秒、出过几次手，领主用了几种招，玩家一下最多掉多少血
    let S = null; const act0 = Ent.prototype.doAct; Ent.prototype.doAct = function (a) { if (S && this.team === 'e' && !this.dead) { this._n = (this._n || 0) + 1; (this._k ||= new Set()).add(a.aIdx >= 0 ? a.aIdx : a.name); } return act0.apply(this, arguments); };
    const hit0 = Dungeon.prototype.onHit; Dungeon.prototype.onHit = function (t) { t._h0 ??= game.t; return hit0.apply(this, arguments); };
    const kill0 = Dungeon.prototype.onKill; Dungeon.prototype.onKill = function (t) { if (S && !t.mtKid && !rrProp(t)) (t.boss ? S.boss : S.mob).push({ t: game.t - (t._h0 ?? game.t), n: t._n || 0, k: t._k ? t._k.size : 0, all: (t.def_.attacks || []).length }); return kill0.apply(this, arguments); };
    bus.on('playerHurt', e => { if (S) { const f = e.dmg / game.player.hpMax; S.hit = Math.max(S.hit, f); S.sum += f; S.hits++; } });
    const stuck = []; const med = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0;
    const run = (id, diff = 0) => {
      tidy(); d.fatigue = 156; const D = new Dungeon(DUNGEONS[id], diff); S = { mob: [], boss: [], hit: 0, sum: 0, hits: 0 }; const c0 = { ...CHAMP_STATS }; D.start(); game.paused = true; bot.deaths = 0; let t = 0; const p0 = inv.count('hpS') + inv.count('hpM'), coins = save.data.coins = 99; let low = 1;
      while (t < 600 && D.state !== 'result' && D.state !== 'failed') { for (let i = 0; i < 30; i++) { try { step(1 / 60); } catch (e) { frameErr('step', e); } t += 1 / 60; } const p = game.player; if (!p.dead) low = Math.min(low, p.hp / p.hpMax); if (D.state === 'dead' && D.deadT < 8) { D.revive(); bot.deaths++; } }
      const ok = D.state === 'result'; if (ok) { D.finishFlip(); menus.close('result'); lootAll(); } total += t; const M = S, b = M.boss[0]; S = null; if (D.state === 'play' && !ok) stuck.push(`${id}+${diff} ${game.player.cls} 房间${D.layout.rooms.indexOf(D.room)}(${D.room.type}) 门${D.doorsOpen ? '开' : '关'} 人(${Math.round(game.player.x)},${Math.round(game.player.y)},${game.player.st}${game.player.act ? ':' + game.player.act.name : ''}) 波${D.waves && D.waves.length} 规则${D.roomRule ? D.roomRule.kind : '-'} 剩：` + ents.filter(e => e.team === 'e' && !e.dead && !rrProp(e)).map(e => `${e.kind} hp${Math.round(e.hp / e.hpMax * 100)}% (${Math.round(e.x)},${Math.round(e.y)},${Math.round(e.z)}) ${e.st}${e.act ? ':' + e.act.name : ''} invul${e.invul > 99 ? '∞' : (e.invul || 0).toFixed(1)}`).join(' ; ')); return { id, diff, lv: DUNGEONS[id].lvl[0], champ: CHAMP_STATS.n - c0.n, show: CHAMP_STATS.show - c0.show, bs: b ? b.t : 0, bk: b && b.all ? b.k / b.all : 0, mobs: M.mob.length, ttk: +med(M.mob.map(x => x.t)).toFixed(1), idle: Math.round(M.mob.filter(x => !x.n).length / (M.mob.length || 1) * 100), boss: b ? `${b.t.toFixed(0)}s ${b.k}/${b.all}招` : '-', hit: Math.round(M.hit * 100), sum: Math.round(M.sum * 100), ok, t: Math.round(t), deaths: bot.deaths, low: Math.round(low * 100), pots: p0 - inv.count('hpS') - inv.count('hpM'), rank: D.result && D.result.rank, hurt: D.hurt };
    };
    for (let k = 0; k < 300 && game.lvl < upTo; k++) {
      const q = questNextMain(); if (!q) { rows.push({ q: '没有主线了' }); break; } const R = { q: q.name, need: q.lvl, at: game.lvl, runs: [], grind: 0 };
      while (game.lvl < q.lvl && R.grind < 8) { const D = Object.values(DUNGEONS).filter(D => !D.hidden && !D.raid && D.lvl[0] <= game.lvl && D.lvl[0] > 0 && !D.abyss).sort((a, b) => b.lvl[0] - a.lvl[0])[0]; R.runs.push(run(D.id)); R.grind++; }
      if (!questAccept(q.id)) { R.bad = questState(q.id); rows.push(R); break; }
      for (let n = 0; n < 4 && !questReady(q.id) && R.runs.filter(x => !x.ok).length < 2; n++) q.goals.forEach((g, i) => { if (goalVal(q, questRec(q.id), i) >= g.n) return; if (['clear', 'kill', 'collect', 'act'].includes(g.type)) { const id = guide.dungeonFor(g); if (id) R.runs.push(run(id, g.diff || 0)); } else questRec(q.id).p[i] = g.n; });
      if (!questReady(q.id)) { R.bad = '没做完：' + q.goals.map((g, i) => `${g.type} ${g.kind || g.key || g.item || g.id || g.dungeon || ''} ${goalVal(q, questRec(q.id), i)}/${g.n}`).join('，'); R.lv = game.lvl; R.sp = game.sp; R.bar = game.skillBar.filter(Boolean).length; rows.push(R); d.questDone[q.id] = 1; delete d.quests[q.id]; continue; }
      if (pol.probe && R.runs.length) { const g0 = gainExp, r0 = rollDrop, t0 = total; gainExp = () => {}; window.rollDrop = rollDrop = () => {}; R.probe = run(R.runs[0].id, 3); gainExp = g0; window.rollDrop = rollDrop = r0; total = t0; }   // 同一个角色再打一遍王者难度，只看数不给经验掉落
      questComplete(q.id); for (let l = lastLv + 1; l <= game.lvl; l++) lvAt[l] = Math.round(total); lastLv = game.lvl; R.t = Math.round(total); R.lv = game.lvl; R.sp = game.sp; R.bar = game.skillBar.filter(Boolean).length; R.wp = inv.equip.weapon && inv.equip.weapon.lvl; rows.push(R); await new Promise(r => setTimeout(r, 0));
    }
    return { rows, stuck, total: Math.round(total), lvAt, err: frameErrs.slice(0, 3).map(e => e.msg + ' ' + String(e.stack || '').split('\n').slice(1, 9).join(' ').replace(/file:\S*?:(\d+:\d+)/g, '$1')) };
  }, { pol: { ...pol, probe: !!process.env.PROBE, up: process.env.MID_UP && JSON.parse(process.env.MID_UP) }, upTo });
  console.log('== ' + cls + ' · ' + pol.n + '：到 Lv' + upTo + ' 战斗用时 ' + (r.total / 60).toFixed(1) + ' 分钟');
  for (const R of r.rows) console.log('  Lv' + R.at + ' → ' + R.lv + '  ' + R.q + (R.grind ? '（等级不够，多刷 ' + R.grind + ' 趟）' : '') + '  ' + (R.runs || []).map(x => x.id + (x.diff ? '+' + x.diff : '') + ' ' + x.t + 's' + (x.ok ? ' ' + x.rank : ' 没打完') + ' 最低血' + x.low + '%' + ` [怪${x.mobs}只 活${x.ttk}s 没出手${x.idle}% 亮招${x.show}/${x.champ} | 领主${x.boss} | 最疼一下${x.hit}% 共掉${x.sum}%]` + (x.deaths ? ' 死' + x.deaths : '') + (x.pots ? ' 药' + x.pots : '')).join(' / ') + (R.probe ? `  王者：${R.probe.t}s [怪活${R.probe.ttk}s 没出手${R.probe.idle}% | 领主${R.probe.boss} | 一下${R.probe.hit}% 共掉${R.probe.sum}% 死${R.probe.deaths}]` : '') + '  SP剩' + R.sp + ' 技能栏' + R.bar + (R.bad ? '  !! ' + R.bad : ''));
  // 按地下城等级分段汇总
  const bands = [[1, 8], [9, 15], [16, 23], [24, 30], [31, 42], [43, 52], [53, 60], [61, 70]], md = a => a.length ? a.sort((x, y) => x - y)[a.length >> 1] : 0, sm = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const band = (L, t) => { for (const [a, b] of bands) { const X = L.filter(x => x && x.lv >= a && x.lv <= b && x.mobs); if (!X.length) continue; console.log(`  ${t} ${a}~${b} 级图 ${X.length} 趟：用时${md(X.map(x => x.t))}s 怪活${md(X.map(x => x.ttk)).toFixed(1)}s 没出手${md(X.map(x => x.idle))}% 亮招${sm(X, x => x.show)}/${sm(X, x => x.champ)} | 领主${md(X.map(x => x.bs)).toFixed(0)}s 见到${Math.round(md(X.map(x => x.bk)) * 100)}%的招 | 一下${md(X.map(x => x.hit))}%（最多${Math.max(...X.map(x => x.hit))}%） 一趟掉${md(X.map(x => x.sum))}% 死${sm(X, x => x.deaths)} 药${sm(X, x => x.pots)}`); } };
  band(r.rows.flatMap(R => R.runs || []), '汇总'); band(r.rows.map(R => R.probe), '王者');
  for (const s of r.stuck) console.log('  没打完：' + s);
  const bad = logs.filter(l => l.type === 'pageerror'); if (bad.length || r.err.length) console.log('  报错', bad.slice(0, 2).map(l => l.text.slice(0, 200)), r.err); await browser.close();
}

let fails = 0; const ok = (c, m, x) => { if (!c) fails++; console.log((c ? '✓ ' : '✗ ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const OUT = 'test/shots/newbie'; fs.mkdirSync(OUT, { recursive: true });
// 一个只会看提示按键的“新手”：每 50 毫秒看一眼页面状态，真的按键盘
async function drive(page, until, sec, onStep) {
  const held = new Set(), want = new Set(), t0 = Date.now(); let last = '', drank = false;   // 提示教过一次喝药以后，自己记得喝
  const sync = async () => { for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
  while (Date.now() - t0 < sec * 1000) {
    const s = await page.evaluate(() => {
      const p = game.player, dg = game.dungeon, P = dg && dg.roomRule, F = p ? coachFoes(2000).sort((a, b) => Math.abs(a.x - p.x) - Math.abs(b.x - p.x)) : [], cage = P && P.kind === 'prologue' && P.cage && !P.cage.dead && P.mark ? P.cage : null, t = cage || F.find(e => !(e.invul > 0)) || null;
      return { scene: game.scene, on: prologue.on, step: dg ? dg.def.id + ':' + dg.layout.rooms.indexOf(dg.room) + ':' + (P && P.i) : game.scene, x: p && p.x, y: p && p.y, st: p && p.st, mark: P && P.mark && !cage ? P.mark : null, foe: t ? { x: t.x, y: t.y } : null, door: !!(dg && dg.doorsOpen && !dg.transition), dir: coach.m && coach.m.door || 'right', W: game.room && game.room.x1, D: DEPTH,
        danger: !!p && coachDanger(p), tip: coach.el && !coach.el.hidden ? coach.el.textContent : '', tipId: coach.cur && coach.cur.T.id, slot: coach.m && coach.m.slot >= 0 ? (KEYMAP['s' + coach.m.slot] || [])[0] : null, hp: p && p.hp / p.hpMax, state: dg && dg.state };
    });
    if (s.step !== last) { last = s.step; if (onStep) await onStep(s, (Date.now() - t0) / 1000); }
    if (await until(s)) { want.clear(); await sync(); return { ok: true, t: (Date.now() - t0) / 1000, s }; }
    want.clear(); const go = (x, y, r = 14) => { if (s.x < x - r) want.add('ArrowRight'); else if (s.x > x + r) want.add('ArrowLeft'); if (s.y < y - 5) want.add('ArrowDown'); else if (s.y > y + 5) want.add('ArrowUp'); };
    if (s.tipId === 'pot' || drank && s.hp < 0.4 && s.hp > 0) { drank = true; await sync(); await page.keyboard.press('Digit1', { delay: 50 }); }
    else if (s.danger && s.st !== 'act') { await sync(); await page.keyboard.down('ArrowDown'); await page.keyboard.press('KeyC', { delay: 50 }); await page.keyboard.up('ArrowDown'); }
    else if (s.slot && s.foe && Math.abs(s.foe.x - s.x) < 110 && Math.abs(s.foe.y - s.y) < 16) { await sync(); await page.keyboard.press(s.slot, { delay: 50 }); }
    else if (s.foe) { const side = s.x < s.foe.x ? -46 : 46, tx = s.foe.x + side; if (Math.abs(s.x - tx) < 26 && Math.abs(s.y - s.foe.y) < 12) { want.add(side < 0 ? 'ArrowRight' : 'ArrowLeft'); await sync(); want.clear(); await sync(); await page.keyboard.press('KeyX', { delay: 40 }); } else go(tx, s.foe.y); }
    else if (s.mark) go(...s.mark);
    else if (s.door) go(...{ left: [10, s.D / 2], right: [s.W - 10, s.D / 2], up: [s.W / 2, 0], down: [s.W / 2, s.D] }[s.dir], 8);   // 只会往右走；提示说了往哪边才改
    await sync(); await page.waitForTimeout(50);
  }
  want.clear(); await sync(); return { ok: false, t: sec };
}
// 城里：跟着任务指引走——有窗口就点最大的那个按钮，没有就点「自动前往」
async function town(page, until, sec, seen) {
  const t0 = Date.now();
  while (Date.now() - t0 < sec * 1000) {
    const s = await page.evaluate(() => ({ scene: game.scene, dg: game.dungeon && game.dungeon.def.id, loc: world && world.S.id, top: menus.top(), big: !!document.querySelector('.npcwin .qbtns .btn.big'), more: typeof npcUI !== 'undefined' && npcUI.N && npcUI.page < npcUI.pages.length - 1, auto: guide.auto, go: !!(guide.el && !guide.el.hidden && guide.el.querySelector('button')), tip: coach.el && !coach.el.hidden ? coach.el.textContent : '', q: Object.keys(save.data.quests || {}), card: !!gearup.cur }));
    if (seen && s.tip) seen.add(s.tip); if (await until(s)) return true;
    if (s.top === 'npc') { if (s.more) await page.keyboard.press('KeyX', { delay: 40 }); else if (s.big) await page.click('.npcwin .qbtns .btn.big').catch(() => {}); else await page.keyboard.press('Escape', { delay: 40 }); }
    else if (s.top === 'dungeon') await page.click('[data-win="dungeon"] .btn.big').catch(() => {});
    else if (s.card) { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/gearup-${Date.now() % 1000}.png` }); await page.click('#gearup [data-gear=wear]').catch(() => {}); }
    else if (s.top) await page.keyboard.press('Escape', { delay: 40 });
    else if (!s.auto && s.go) await page.click('#qguide button').catch(() => {});
    await page.waitForTimeout(250);
  }
  return false;
}
async function newChar(page, idx = 0) {
  await page.goto(`${URL_BASE}?mute`); await page.waitForFunction(() => window.__READY); await page.waitForTimeout(700);
  if (await page.locator('text=不登录直接玩').count()) await page.click('text=不登录直接玩'); if (await page.locator('text=进入游戏').count()) await page.click('text=进入游戏');
  await page.waitForTimeout(400); await page.click('#charsel button:has-text("创建角色")'); await page.waitForTimeout(400); await page.click(`.clscard >> nth=${idx}`); await page.waitForTimeout(200); await page.click('text=创建并开始');
}
if (part === 'play') {
  const { browser, page, logs } = await launch({ newbie: true }), shot = n => page.screenshot({ path: `${OUT}/${n}.png` }), cls = process.argv[3] || 'sword';
  await newChar(page, ['sword', 'gun', 'mage', 'fighter', 'priest'].indexOf(cls));
  await page.waitForFunction(() => prologue.on && game.dungeon, null, { timeout: 60000 }); await page.waitForTimeout(1400); await shot('01-prologue');
  ok(await page.evaluate(() => !menus.top() && coach.forced && coach.cur.T.id === 'spot'), '建好角色直接进开场，不弹操作说明，提示先走到光圈里');
  const tips = [];
  const r = await drive(page, s => !s.on, 180, async (s, t) => { tips.push(`${t.toFixed(0)}s ${s.step} ${s.tip}`); await page.waitForTimeout(450); await shot('02-' + s.step.replace(/:/g, '-')); });
  for (const t of tips) console.log('   ', t);
  ok(r.ok, `开场小剧情打完：${r.t.toFixed(0)} 秒`);
  await page.waitForTimeout(1500); await shot('03-town');
  const T = await page.evaluate(() => ({ scene: world && world.S.id, fat: save.data.fatigue, lvl: game.lvl, top: menus.top(), done: Object.keys(uiPref('coachDone')), bar: MENUBAR.filter(b => !menubar.btns[b[0]].hidden).map(b => b[1]), left: document.querySelectorAll('#prline,#prskip,#prfade.on').length, auto: save.data.autoSk, sk: game.skillBar.filter(Boolean).length, sp: game.sp, err: frameErrs.map(e => e.msg).slice(0, 3) }));
  ok(T.scene === 'seria_room' && T.lvl === 1 && !T.left && !T.err.length, '演完到赛丽亚的房间，界面收拾干净', T); ok(T.bar.length <= 8 && !T.bar.includes('团本'), '1 级菜单只有用得上的几个：' + T.bar.join(' '));
  // 接着做头两个主线：铁匠林纳斯 → 开始冒险（洛兰）
  const seen = new Set(); ok(await town(page, s => s.scene === 'dungeon' && s.dg === 'lorien', 120, seen), '跟着指引：赛丽亚 → 林纳斯 → 进洛兰'); console.log('    城里的提示：', [...seen].join(' | '));
  await page.waitForTimeout(700); await shot('04-lorien'); const dTips = new Set(); let n5 = 0;
  const D = await drive(page, async s => { if (s.tip && !dTips.has(s.tip)) { dTips.add(s.tip); await shot('05-tip' + n5++); } return s.state === 'result' || s.state === 'dead' || s.scene === 'town'; }, 240);
  await page.waitForTimeout(1200); await shot('06-result'); const R = await page.evaluate(() => ({ st: game.dungeon && game.dungeon.state, rank: game.dungeon && game.dungeon.result && game.dungeon.result.rank, t: game.dungeon && Math.round(game.dungeon.t), hurt: game.dungeon && game.dungeon.hurt, pots: 15 - inv.count('hpS') }));
  ok(D.ok && R.st === 'result', '第一张图打完', R); console.log('    地下城里的提示：', [...dTips].join(' | '), JSON.stringify(R));
  console.log('   ', JSON.stringify(T)); const bad = logs.filter(l => l.type === 'pageerror'); ok(!bad.length, '没有页面报错', bad.slice(0, 3)); await browser.close();
}
if (part === 'check') {
  const { browser, page, logs } = await launch({ newbie: true }), ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  // —— 开场：跳过、打不死、不重复放 ——
  await newChar(page); await page.waitForFunction(() => prologue.on && game.dungeon, null, { timeout: 60000 });
  let r = await ev(() => ({ reg: !!DUNGEONS.prologue, auto: save.data.autoSk, fat: save.data.fatigue, coins: save.data.coins, help: menus.isOpen('help') })); ok(!r.reg && r.auto && !r.help, '开场不登记成正式地下城；新角色默认自动学技能；不弹说明', r);
  await ev(() => { game.player.hp = 0; killEnt(game.player, { team: 'e' }, {}); }); await wait(600); const al = await ev(() => ({ dead: game.player.dead, st: game.dungeon.state, coins: save.data.coins })); ok(!al.dead && al.st === 'play' && al.coins === r.coins, '开场里死不了，也不花复活币', al);
  await page.click('#prskip'); await page.waitForFunction(() => game.scene === 'town' && !prologue.on, null, { timeout: 20000 }); await wait(1800);
  let t = await ev(() => ({ fat: save.data.fatigue, max: save.data.fatigueMax, els: document.querySelectorAll('#prline,#prskip,#prfade').length, lvl: game.lvl, want: prologue.want(), loc: world.S.id })); ok(t.loc === 'seria_room' && !t.els && t.lvl === 1 && !t.want && t.fat >= r.fat, '跳过：马上到赛丽亚的房间，不扣疲劳，下次不再放', t);
  // —— 说明窗口 ——
  await ev(() => menus.open('help')); t = await ev(() => ({ top: document.querySelectorAll('.helptop>div').length, open: document.querySelector('.helpall').open, b: [...document.querySelectorAll('[data-help]')].map(b => b.dataset.help) })); ok(t.top === 8 && !t.open && t.b.length === 2, '说明窗口先放 8 个最常用的，完整按键表收着', t); await page.screenshot({ path: `${OUT}/10-help.png` });
  await page.click('[data-help=prologue]'); await page.waitForFunction(() => prologue.on && game.dungeon, null, { timeout: 20000 }); ok(true, '说明窗口里可以再看一遍开场'); await wait(300); await ev(() => { menus.open('system'); menus.closeAll(); goTown(); }); await wait(900);
  t = await ev(() => ({ on: prologue.on, els: document.querySelectorAll('#prline,#prskip').length, tip: coach.forced })); ok(!t.on && !t.els && !t.tip, '从系统菜单回城也收拾干净', t);
  // —— 菜单按等级出现 ——
  const bar = () => ev(() => { menubar.t = 0; menubar.tick(); return MENUBAR.filter(b => !menubar.btns[b[0]].hidden).map(b => b[0]); });
  const b1 = await bar(); await ev(() => { game.lvl = 10; }); const b10 = await bar(); await ev(() => { game.lvl = 1; save.chars.push({ lvl: 30, cls: 'gun', name: '老号' }); nbTop.t = -1e9; }); const bv = await bar(), want2 = await ev(() => nbNew()); await ev(() => { save.chars.pop(); nbTop.t = -1e9; });
  ok(!b1.some(x => ['raid', 'pvp', 'guild', 'achieve', 'cash'].includes(x)) && b1.includes('inv') && b10.includes('pvp') && b10.includes('guild') && !b10.includes('raid') && bv.includes('raid') && !want2, `菜单：1 级 ${b1.length} 个，10 级 ${b10.length} 个，有老号的账号 ${bv.length} 个`, { b1, b10, bv });
  await page.keyboard.press('KeyP'); await wait(200); ok(await ev(() => menus.top() === 'duel' || menus.isOpen('duel')), '按钮没出来时快捷键照样能用'); await ev(() => menus.closeAll());
  // —— 自动学技能 ——
  t = await ev(() => { const o = {}; const n0 = game.skillBar.filter(Boolean).length; while (game.lvl < 12) gainExp(expNeed(game.lvl) - game.exp); o.n0 = n0; o.n = game.skillBar.filter(Boolean).length; o.sp = game.sp; o.block = [...skillPages().base].filter(id => SKILLS[id] && !skillUpBlock(id)); o.fresh = coach.fresh.length; return o; });
  ok(t.n >= t.n0 + 4 && !t.block.length && t.fresh > 0, `自动学技能：升到 12 级，技能栏 ${t.n0} → ${t.n} 个，能学的都学了`, t);
  t = await ev(() => { const id = game.skillBar.find(x => x && game.skillLv[x] > 1); menus.open('skills'); skillDown(id); autoSkillOff(); const lv = game.skillLv[id]; gainExp(expNeed(game.lvl) - game.exp); return { keep: game.skillLv[id] === lv, off: save.data.autoSk, btn: !!document.querySelector('[data-autosk]') }; }); ok(t.keep && t.off === false && t.btn, '自己降过级就停止自动加点，技能窗里有开关', t);
  await page.screenshot({ path: `${OUT}/11-skills.png` }); await ev(() => { menus.closeAll(); save.data.autoSk = true; autoSkillRun(); });
  // —— 好装备卡片 ——
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; gearup.q.length = 0; gearup.close(); menus.closeAll(); const good = rollEquip({ slot: 'weapon', lvl: 12, rar: 3, cls: game.player.cls, wtype: inv.equip.weapon.wtype }), bad = rollEquip({ slot: 'top', lvl: 1, rar: 0 }); giveItem(bad); giveItem(good); await W(700); o.up = equipCompare(good)?.v; o.card = !!document.querySelector('#gearup'); o.cur = gearup.cur === good; window.__good = good; return o; });
  ok(t.card && t.cur, '捡到更好的武器：弹卡片', t); await page.screenshot({ path: `${OUT}/12-gearup.png` }); if (t.card) await page.click('#gearup [data-gear=wear]'); t = await ev(() => ({ worn: inv.equip.weapon === __good, card: !!document.querySelector('#gearup'), q: gearup.q.length })); ok(t.worn && !t.card, '点一下就换上', t);
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; await enterDungeon('lorien', 0); await W(500); const it = rollEquip({ slot: 'bottom', lvl: 12, rar: 3 }); giveItem(it); await W(700); o.fight = !!gearup.cur; for (const e of ents) if (e.team === 'e') { e.hp = 0; killEnt(e, game.player, {}); } await W(900); o.clear = gearup.cur === it; setPref('gearCard', false); gearup.close(); gearup.q.length = 0; giveItem(rollEquip({ slot: 'shoes', lvl: 13, rar: 4 })); await W(600); o.off = !!gearup.cur; setPref('gearCard', true); return o; }); ok(!t.fight && t.clear && !t.off, '打怪时不弹，清完房才弹；设置里能关', t);
  // —— 情境提示 ——
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, p = game.player; game.lvl = 5; save.chars.forEach(c => c.lvl = 5); nbTop.t = -1e9; coach.reset(); coach.hide(); gearup.close(); gearup.q.length = 0; for (const T of COACH) if (!['pot', 'step', 'align'].includes(T.id)) coach.learn(T.id);
    const tip = () => coach.cur && coach.cur.T.id; p.hp = p.hpMax * 0.3; await W(300); o.pot = tip(); o.txt = coach.el.textContent; bus.emit('itemUse', {}); await W(200); o.potOk = coach.learnt('pot') && coach.el.classList.contains('ok'); p.hp = p.hpMax; await W(1800);
    telegraph({ x: p.x, y: p.y, r: 60, dur: 2, fire() {} }); await W(250); o.step = tip(); doBackstep(p, 'down'); await W(250); o.stepOk = coach.learnt('step'); await W(1800); coach.whiff = 2; await W(200); o.align = tip(); coach.whiff = 0; bus.emit('playerHit', {}); await W(200); o.alignOk = coach.learnt('align');
    coach.reset(); coach.hide(); setPref('coach', false); p.hp = p.hpMax * 0.3; await W(400); o.off = tip(); setPref('coach', true); save.chars[0].lvl = 40; nbTop.t = -1e9; await W(400); o.vet = tip(); return o; });
  ok(t.pot === 'pot' && /1/.test(t.txt) && t.potOk && t.step === 'step' && t.stepOk && t.align === 'align' && t.alignOk, '情境提示：血少→喝药，红圈→后跳，打空→对齐，做对就记住', t); ok(!t.off && !t.vet, '设置里关掉 / 有老号的账号：不出提示', t);
  // —— 审查里查出来的边角（docs/NEWBIE.md §7） ——
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; const D = new Dungeon(DUNGEONS.lorien, 0), D2 = new Dungeon(DUNGEONS.lorien, 1); D.start(); await W(300); o.soft = D.D.atk / DIFFS[0].atk; o.hard = D2.D.atk === DIFFS[1].atk; o.sky = skyMul().atkMul === D.D.atk; for (const e of ents) if (e.team === 'e') e.remove = e.dead = true; const b = spawnMonster('goblinChief', 500, 100, { lvl: 3, boss: true }), A = b.def_.attacks.find(a => a.clip === 'roar'), n0 = ents.length; A.act.events[0].fn ? A.act.events[0].fn(b) : A.act.events[0][1](b); const k = ents.slice(n0).find(e => e.kind === 'goblin' || e.kind === 'goblinThrower'); o.n = ents.length - n0; o.kid = k && k.atk / spawnMonster(k.kind, 900, 100, { lvl: k.lvl }).atk; await goTown(); await W(300); return o; }).catch(e => ({ e: String(e).slice(0, 300) }));
  ok(Math.abs(t.soft - 0.6) < 0.01 && t.hard && t.sky && Math.abs(t.kid - 0.6) < 0.05, '第一张图领主叫来的小怪也降了攻；高难度不降', t);
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, ach = () => JSON.stringify(achData().c.kill ?? achData().c); save.data.fatigue = 0; inv.equip.weapon ||= makeItem(inv.items.find(x => x.slot === 'weapon')?.key || 'katana_1'); const w = inv.equip.weapon, d0 = w.dur, c0 = save.data.coins, k0 = ach(); await prologue.start(false); await W(500); const dg = game.dungeon; for (const m of ents.filter(e => e.team === 'e')) { m.hp = 0; killEnt(m, game.player, {}); } for (let i = 0; i < 3; i++) { const m = spawnMonster('goblin', 700, 100, { lvl: 1 }); m.noLoot = true; m.hp = 0; killEnt(m, game.player, {}); } await W(100); o.kills = dg.kills; o.ach = ach() === k0; game.player.hp = 0; killEnt(game.player, { team: 'e' }, {}); await W(300); o.alive = !game.player.dead; o.dur = w.dur === d0; o.coins = save.data.coins === c0; dg.roomRule.i = 99; dg.doorsOpen = true; const to = Object.keys(dg.room.doors).find(k => dg.room.doors[k]); dg.go(to); o.go = !!dg.transition; await W(1500); o.room = dg.layout.rooms.indexOf(dg.room); o.fat = save.data.fatigue; 
    save.data.fatigue = 100; new Dungeon(DUNGEONS.lorien, 0).start(); await W(300); o.off = !prologue.on && !document.querySelector('#prskip'); o.still = game.scene === 'dungeon' && game.dungeon.def.id === 'lorien'; await goTown(); await W(300); return o; });
  ok(t.kills >= 3 && t.ach && t.alive && t.dur && t.coins, '重看开场：不算击杀 / 成就，死了不掉耐久', t); ok(t.go && t.room === 1 && t.fat === 0, '疲劳是 0 也能走完开场，不扣疲劳', t); ok(t.off && t.still, '被别的地下城顶掉：开场的按钮和标记都撤掉', t);
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; game.lvl = 5; save.chars.forEach(c => c.lvl = 5); nbTop.t = -1e9; coach.reset(); coach.hide(); for (const T of COACH) if (T.id !== 'door') coach.learn(T.id); gearup.q.length = 0; const dg = new Dungeon(DUNGEONS.lorien, 0); dg.start(); await W(300); gearup.close(); const go = [];
    for (const dir of ['up', 'down', 'left', 'right']) { dg.room.doors = { [dir]: dg.layout.boss }; dg.room.cleared = true; dg.doorsOpen = true; for (const e of ents) if (e.team === 'e') e.remove = e.dead = true; coach.hide(); coach.gap = 0; coach.cool = {}; coach.doorT = 9; await W(250); go.push([dir, coach.cur && coach.cur.T.id, coach.el.textContent, coach.m && coach.m.door]); if (dir === 'down') o.shot = 1; } o.go = go; o.learnt = coach.learnt('door'); return o; });
  ok(t.go.every(([d, id, s, m]) => id === 'door' && m === d && s.includes({ up: '上', down: '下', left: '左', right: '右' }[d])) && !t.learnt, '门开了 8 秒还没走：说清是哪边的门，画箭头', t); await ev(() => { game.dungeon.room.doors = { down: game.dungeon.layout.boss }; coach.hide(); coach.gap = 0; coach.doorT = 9; }); await wait(400); await page.screenshot({ path: `${OUT}/13-door.png` }); await ev(() => goTown()); await wait(400);
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}, r0 = coop.role, s0 = coop.state; coop.role = 'host'; coop.state = 'prep'; await prologue.start(false); await W(300); o.prep = prologue.on; coop.role = r0; coop.state = s0; game.skillBar.fill(null); await prologue.start(false); await W(400); const dg = game.dungeon; dg.enter(dg.layout.rooms[1], 'left'); await W(400); o.ask = coach.cur && coach.cur.T.id; for (const m of ents.filter(e => e.team === 'e' && !e.dead)) { m.hp = 0; killEnt(m, game.player, {}); } await W(400); o.i = dg.roomRule.i; await goTown(); await W(400); return o; });
  ok(!t.prep, '组队准备的时候不能重看开场', t); ok(t.ask !== 'skill' && t.i >= 1, '技能栏空着：跳过"放技能"那一步', t);
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; game.lvl = 12; save.chars.forEach(c => c.lvl = 12); nbTop.t = -1e9; gearup.close(); gearup.q.length = 0; const it = rollEquip({ slot: 'weapon', lvl: 12, rar: 5, cls: game.player.cls, wtype: inv.equip.weapon.wtype }), L = storageList('char'); L.push(it); storageTake(it, 'char'); await W(700); o.has = inv.items.includes(it); o.card = !!gearup.cur; const g0 = GD.data; game.lvl = 5; save.chars.forEach(c => c.lvl = 5); nbTop.t = -1e9; o.g0 = nbShow('guild'); GD.data = { invites: [{}] }; o.g1 = nbShow('guild'); GD.data = g0; return o; });
  ok(t.has && !t.card, '从仓库取出来的不弹卡片', t); ok(!t.g0 && t.g1, '有人邀请进公会：不到 10 级也看得到「公会」', t);
  t = await ev(() => { const J = Object.entries(CLASSES[game.player.cls].jobs).find(([, j]) => j.auto && j.auto.length) || []; save.data.autoSk = true; game.lvl = 20; game.sp = 0; autoSkillRun(); const id = (J[1] && J[1].auto || [])[0]; if (!id) return { skip: 1 }; delete game.skillLv[id]; game.job = J[0]; bus.emit('jobChange', { job: J[0] }); const o = { id, lv: game.skillLv[id], sp: game.sp }; menus.open('skills'); autoSkillOff(); o.saved = JSON.parse(localStorage.getItem(save.key)).chars[save.cur].autoSk; menus.closeAll(); return o; });
  ok(t.skip || t.lv === 1 && t.sp === 0, '转职白送的技能不花 SP', t); ok(t.skip || t.saved === false, '停掉自动学习马上存盘', t);
  // —— 老玩家用真实的默认设置（别的测试用 oldHand 预置，量不到这里） ——
  t = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), o = {}; game.lvl = 70; save.chars.forEach(c => c.lvl = 70); nbTop.t = -1e9; for (const k of ['coach', 'gearCard', 'menuAll', 'prologue', 'coachDone']) setPref(k, PREF_DEFAULT[k]); coach.hide(); coach.shown = {}; o.want = prologue.want(); await enterDungeon('lorien', 0); await W(500); const p = game.player; p.hp = p.hpMax * 0.3; await W(500); o.tip = coach.cur && coach.cur.T.id; await goTown(); await W(300); menubar.t = 0; menubar.tick(); o.hid = MENUBAR.filter(b => menubar.btns[b[0]].hidden).map(b => b[0]); return o; });
  ok(!t.want && !t.tip && !t.hid.length, '70 级老玩家（默认设置）：没有开场、没有提示、菜单全在', t);
  const bad = logs.filter(l => l.type === 'pageerror'), fe = await ev(() => frameErrs.map(e => e.msg).slice(0, 3)); ok(!bad.length && !fe.length, '没有页面报错', { bad: bad.slice(0, 2), fe }); await browser.close();
}
if (part === 'touch') {
  const { chromium, devices, CHROME_EXE } = await import('./lib.mjs'), browser = await chromium.launch({ headless: true, executablePath: CHROME_EXE }), errs = [];
  const ctx = await browser.newContext({ ...devices['iPhone 13 landscape'], viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }), page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message)); const wait = ms => page.waitForTimeout(ms), shot = n => page.screenshot({ path: `${OUT}/${n}.png` });
  await page.goto(`${URL_BASE}?mute`); await page.waitForFunction(() => window.__READY); await wait(800); if (await page.locator('text=不登录直接玩').count()) await page.tap('text=不登录直接玩'); if (await page.locator('text=进入游戏').count()) await page.tap('text=进入游戏');
  await wait(500); await page.tap('#charsel button:has-text("创建角色")'); await wait(500); await page.tap('text=创建并开始'); await page.waitForFunction(() => prologue.on && game.dungeon, null, { timeout: 60000 }); await wait(1200); await shot('20-m-spot');
  // 提示条和跳过按钮不压住任何虚拟按键
  const hit = () => page.evaluate(() => { const R = s => { const e = document.querySelector(s); return e && e.offsetWidth ? e.getBoundingClientRect() : null; }, A = ['#coach', '#prskip', '#prline', '#gearup'].map(s => [s, R(s)]).filter(x => x[1]), out = []; for (const b of document.querySelectorAll('#touch .tbtn')) { const r = b.getBoundingClientRect(); if (!r.width || getComputedStyle(b).visibility === 'hidden') continue; for (const [s, a] of A) if (a.left < r.right - 2 && a.right > r.left + 2 && a.top < r.bottom - 2 && a.bottom > r.top + 2) out.push(s + ' 压住 ' + (b.dataset.id || b.textContent)); } for (const [s, a] of A) if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) out.push(s + ' 出屏'); return { out, tip: coach.el && !coach.el.hidden ? coach.el.textContent : '', hl: [...document.querySelectorAll('.cohl')].map(b => b.dataset.id || b.textContent) }; });
  let r = await hit(); ok(!r.out.length && /拖动/.test(r.tip), '手机：走路提示，不压按键', r); ok(await page.evaluate(() => touch.col[4].classList.contains('hidden') && prologue.els[0].getBoundingClientRect().top > 35), '手机：1 级没有「团本」键，跳过按钮不压血条');
  const stepTo = async (room, i) => { await page.evaluate(([room, i]) => { const dg = game.dungeon; if (dg.layout.rooms.indexOf(dg.room) !== room) { dg.transition = null; dg.enter(dg.layout.rooms[room], 'left'); } const P = dg.roomRule; for (const e of ents) if (e.team === 'e' && !e.def_.roomProp) { e.remove = true; e.dead = true; } P.i = i; P.due = 1; P.mark = null; }, [room, i]); await wait(900); };
  await stepTo(0, 1); r = await hit(); await shot('21-m-attack'); ok(!r.out.length && r.hl.includes('atk'), '手机：打怪提示，攻击键发亮', r);
  await stepTo(1, 0); r = await hit(); await shot('22-m-skill'); ok(!r.out.length && r.hl[0] === 'k0', '手机：技能提示，第一个技能键发亮', r);
  await stepTo(2, 0); r = await hit(); await shot('23-m-step'); ok(!r.out.length && r.hl[0] === 'bs', '手机：后跳提示，后跳键发亮', r);
  await page.tap('#prskip'); await page.waitForFunction(() => game.scene === 'town' && !prologue.on, null, { timeout: 20000 }); await wait(2600); r = await hit(); await shot('24-m-town'); ok(!r.out.length, '手机：点得到「跳过开场」，进城后提示不压按键', r);
  await page.evaluate(() => { game.lvl = 12; giveItem(rollEquip({ slot: 'weapon', lvl: 12, rar: 3, cls: game.player.cls, wtype: inv.equip.weapon.wtype })); }); await wait(700); r = await hit(); await shot('25-m-gearup'); const card = await page.locator('#gearup').count(); ok(card && !r.out.length, '手机：好装备卡片不压按键', r); if (card) { await page.tap('#gearup [data-gear=wear]'); ok(await page.evaluate(() => inv.equip.weapon.rar === 3), '手机：点一下换上'); }
  await page.evaluate(() => menus.open('help')); await wait(400); await shot('26-m-help'); await page.evaluate(() => { menus.closeAll(); game.lvl = 1; menus.open('system'); }); await wait(400); await shot('27-m-menu'); const tm = await page.evaluate(() => [...document.querySelectorAll('[data-tm]')].map(b => b.dataset.tm)); ok(!tm.includes('raid') && !tm.includes('abyss') && tm.includes('inv'), '手机：1 级菜单没有用不上的图标', tm);
  ok(!errs.length, '没有页面报错', errs.slice(0, 2)); await browser.close();
}
console.log(fails ? `${fails} 项失败` : '全部通过'); process.exit(fails ? 1 : 0);
