// 命运抉择（docs/FATE.md）：五个大职业的每一招、每一种效果都真放一次；机器人从第 1 层走到第 20 层；存档不动、中途回城接着打、倒下、每周奖励、键盘和手机选牌。用法：node test/fate.mjs [--table 每招的实测伤害] [--runs N 机器人每个转职打 N 局看难度] [--heat N]
import { launch, URL_BASE } from './lib.mjs';
import { pageInit } from './skill_probe.mjs';
import fs from 'node:fs';
const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1] || true; }, TABLE = !!arg('table'), RUNS = +arg('runs') || 0, HEAT = +arg('heat') || 0;
let nBad = 0, nAll = 0; const ok = (c, name) => { nAll++; if (!c) nBad++; console.log((c ? '✓ ' : '✗ ') + name); };
fs.mkdirSync('test/shots', { recursive: true });
let browser, page; const logs = [];
const open = async (cls, q = '') => { if (browser) await browser.close(); const L = await launch({ width: 1280, height: 720 }); ({ browser, page } = L); logs.push(L.logs); page.setDefaultTimeout(60000); await page.goto(URL_BASE + '?town&mute&fresh&cls=' + cls + q); await page.waitForFunction(() => window.__READY); };
const ready = job => page.evaluate(job => { save.data.job = game.job = job || openJobs(save.data.cls)[0]; game.lvl = 30; game.gold = 12345; learnCommon(); recalcStats(game.player); save.write(); }, job);
const enter = async (heat = 0) => { await page.evaluate(h => { fate.start(h); }, heat); await page.waitForFunction(() => !!game.fate && menus.top() === 'fatepick'); };
/* ---- 机器人：自己选牌、挑门、打怪；__god 时不掉血 ---- */
const pilot = () => {
  game.paused = true; window.toastMsg = () => { }; window.F0 = 0; window.ROOMS = []; let dir = null; const r0 = bot.route0 ||= bot.route; bot.on = true;
  bot.route = function (D) {
    if (!(D instanceof FateRun)) return r0.call(this, D); const p = game.player, L = Object.entries(D.room.doors); if (!L.length || !D.armed && !D.let && D.at(p)) return null; if (dir && dir.n === D.room.n) return dir.d;
    const w = L.map(([d, r]) => [d, ({ skill: fateSkN(game.fate) < 5 ? 5 : 2, forge: 3, stat: 2, relic: 3, rule: 4, rest: p.hp < p.hpMax * 0.5 ? 9 : 0.5, shop: game.fate.gold > 60 ? 4 : 1, boss: 1 })[r.kind] * (0.6 + Math.random() * 0.8)]).sort((a, b) => b[1] - a[1]); dir = { n: D.room.n, d: w[0][0] }; return dir.d;
  };
  window.auto = () => {
    if (fate.cur) { const C = fate.cur, R = game.fate, sc = c => c.r * 1.2 + ({ skill: fateSkN(R) < 5 ? 3 : 1, up: 2, mod: 2.2, stat: 1.5, relic: 2, rule: 2 })[c.k] + Math.random(); let i = 0, b = -9; C.cards.forEach((c, j) => { const s = sc(c); if (s > b) { b = s; i = j; } }); fate.choose(i); return true; }
    if (fate.shop && menus.isOpen('fateshop')) { fate.shop.forEach((g, i) => { if (!g.sold && game.fate.gold >= g.price && !(g.own === 'heal' && game.player.hp > game.player.hpMax * 0.7)) fate.buy(i); }); menus.close('fateshop'); return true; } return false;
  };
  window.fly = async (ms, god) => {
    const t0 = performance.now(); while (performance.now() - t0 < ms) {
      if (auto()) continue; const D = game.dungeon; if (!D || D.state === 'over') return 'over'; if (D.wait) { await new Promise(r => setTimeout(r, 30)); continue; }
      if (god) { game.player.hp = game.player.hpMax; game.player.mp = game.player.mpMax; } game.paused = false; step(1 / 60); game.paused = true; F0++; let R = ROOMS.at(-1);
      if (!R || R.n !== game.fate.n) { if (R) R.t = (F0 - R.f) / 60; ROOMS.push(R = { n: game.fate.n, f: F0, k: D.room.kind, src: D.room.src, hp: game.player.hp / game.player.hpMax }); }
      if (F0 - R.f > 60 * 300) return `卡在第 ${R.n} 层 ${R.k} ${R.src}：${ents.filter(e => e.team === 'e' && !e.dead).map(e => e.name + ' ' + Math.round(e.hp) + '/' + e.hpMax).join('，')} 玩法 ${D.roomRule && D.roomRule.kind} 门 ${D.doorsOpen} ${D.state}`;
    } return null;
  };
};
const flyAll = async god => { for (; ;) { const s = await page.evaluate(g => fly(400, g), god); if (s) return s; } };
if (RUNS) {   // 难度：机器人打得不聪明（会挨打、乱选牌），它的中位数大概是新手第一两局的样子
  const all = []; for (const cls of ['sword', 'gun', 'mage', 'fighter', 'priest']) { await open(cls); const jobs = await page.evaluate(() => openJobs(save.data.cls));
    for (let i = 0; i < RUNS * jobs.length; i++) { const job = jobs[i % jobs.length]; await ready(job); await page.evaluate(() => { fate.data().heat = 5; fate.data().run = null; game.paused = false; }); await enter(HEAT); await page.evaluate(pilot); const s = await flyAll(false), r = await page.evaluate(() => ({ n: game.fate.n, win: !!(fate.res && fate.res.win) && game.dungeon.state === 'over', t: Math.round(F0 / 60), boss: ROOMS.filter(r => r.k === 'boss' && r.t).map(r => `${r.n}:${Math.round(r.t)}s`).join(' '), sk: fateSkIds(game.fate).map(k => SKILLS[k].name).join(' ') }));
      all.push(r); console.log(cls, job, r.win ? '登顶' : '第 ' + r.n + ' 层', r.t + 's', r.boss, r.sk, s === 'over' ? '' : s); await page.evaluate(() => { bot.on = false; input.virt = {}; if (game.dungeon.state !== 'over') fate.end(false); game.paused = false; return fate.back(); }); await page.waitForFunction(() => game.scene === 'town' && !game.fate); } }
  const n = all.map(r => r.win ? 21 : r.n).sort((a, b) => a - b); console.log(`${all.length} 局：登顶 ${n.filter(x => x > 20).length}，中位第 ${n[n.length >> 1]} 层，四分位 ${n[n.length >> 2]}，平均 ${Math.round(all.reduce((s, r) => s + r.t, 0) / all.length)} 秒`); await browser.close(); process.exit(0);
}
/* ---------------- 一、表 ---------------- */
await open('sword');
const D = await page.evaluate(() => { const bad = []; for (const L of [...FATE_MAPS, ...FATE_BOSS]) for (const id of L) if (!DUNGEONS[id]) bad.push('没有这张图 ' + id); for (const L of FATE_BOSS) for (const id of L) if ((DUNGEONS[id].bossProps || []).length) bad.push(id + ' 的领主要靠场景物件'); for (const id of FATE_BAN) if (!SKILLS[id]) bad.push('没有这招 ' + id); for (const id in FATE_PW) if (!SKILLS[id]) bad.push('没有这招 ' + id);
  for (const k in FATE_RELICS) if (!ITEMS[k] || !itemIconSrc(k)) bad.push('遗物没有图 ' + k); for (const k in FATE_RULES) { const U = FATE_RULES[k]; if (!U.n || !U.t || U.c.length !== 1) bad.push('命格不全 ' + k); for (const m of U.mods || []) if (!EVO_MODS[m]) bad.push(k + ' 的效果不存在'); } for (const P of FATE_PRIZES) for (const [k] of P.items) if (!ITEMS[k]) bad.push('奖励不存在 ' + k);
  const T = [...Object.values(FATE_RULES).map(u => u.n + u.t), ...Object.values(FATE_RELICS).map(r => r[1]), ...Object.values(FATE_STATS).map(s => s.n + s.t(1))]; for (const t of T) if (/[!！]|——|[A-Za-z]{2}/.test(t)) bad.push('文案 ' + t); return bad; });
ok(!D.length, '表里的图、技能、遗物、命格、奖励都对得上' + (D.length ? '：' + D.join('；') : ''));
/* ---------------- 二、每一招、每一种效果 ---------------- */
const weak = [], rows = []; let nSk = 0, nMod = 0;
for (const cls of ['sword', 'gun', 'mage', 'fighter', 'priest']) {
  const spec = (() => { try { return JSON.parse(fs.readFileSync('docs/skills/' + cls + '.json', 'utf8')).skills; } catch { return {}; } })();
  await open(cls); await ready(); await enter(); await page.evaluate(() => fateJobArt(openJobs(save.data.cls))); await page.waitForTimeout(1500); await page.evaluate(pageInit);
  await page.evaluate(spec => {
    const p = game.player, R = game.fate, dg = game.dungeon; fate.cur = null; menus.closeAll(); R.init = 0; game.timers.length = 0; dg.update = () => { }; game.paused = true; game.room.hazards = []; dg.roomRule = null; M.step(5);
    M.keys0 = new Set(Object.keys(p)); M.base0 = Object.fromEntries(Object.keys(p).filter(k => p[k] === null || p[k] === undefined || typeof p[k] !== 'object' && typeof p[k] !== 'function').map(k => [k, p[k]]));
    M.fate = (id, mods) => {
      const S = SKILLS[id], o = spec[id + '@' + S.job] || spec[id] || {}, hold = o.input === 'hold' ? (o.holdT || 1) : 0; R.sk = { [id]: { lv: 1, mods } }; game.skillLv[id] = fateSkLv(id); fate.sync(); M.seed(0x5eed); M.reset(); Object.defineProperty(p, 'crit', { get: () => -9, set() { }, configurable: true, enumerable: true }); p.wtForce = 'ok';
      const L = [[70, 0], [115, 14], [180, -16], [260, 8], [370, -30]].map(([dx, dy]) => { const m = spawnMonster('goblin', 500 + dx, 100 + dy); Object.assign(m, { _fate: 1, control: null, act: null, hpMax: 1e9, hp: 1e9, invul: 0, evade: 0, face: -1 }); m.setState('idle'); return m; });
      if (o.hp) p.hp = p.hpMax * o.hp; if (S.airOnly || o.air) { p.vz = 420; p.z = 1; p.setState('jump'); M.step(o.airDelay ?? 8); }
      game.skillBar[0] = id; let on = false, end = 0, quiet = 0, sum = 0, err = '';
      try { for (let f = 1; f <= 700; f++) { if (f === 1) input.virt.s0 = 2; else if (hold && f < hold * 60) input.virt.s0 = 1; else delete input.virt.s0; const mp0 = p.mp; step(1 / 60); const mine = p.st === 'act' && p.act && p.act.skill === id; if (!on && (mine || p.mp < mp0 - 1 || p.cool[id] > 0)) on = true; if (on && !end && !mine) end = f; const d = L.reduce((s, m) => s + m.hpMax - m.hp, 0); quiet = d > sum ? 0 : quiet + 1; sum = d; if (on && end && quiet > (sum ? 100 : 240) || !on && f > 40) break; } } catch (e) { err = String(e.stack || e).slice(0, 200); }
      return { on, dmg: sum, end, err };
    };
  }, spec);
  const ids = await page.evaluate(() => { game.fate.sk = {}; return fate.pool(); }); nSk += ids.length; ok(ids.length >= 60, `${cls} 能学的招 ${ids.length} 个`);
  for (const id of ids) {
    const r = await page.evaluate(id => { const b = M.fate(id, []), K = game.fate.sk[id]; K.mods = []; const m = {}; for (const k of fate.modsFor(id)) m[k] = M.fate(id, [k]); return { b, m, cd: SKILLS[id].cd || 0, n: SKILLS[id].name }; }, id);
    rows.push({ 招: r.n, id, 冷却: r.cd, 伤害k: Math.round(r.b.dmg / 1000), 收招帧: r.b.end, 比该有的: +(r.b.dmg / 1000 / (135 * Math.max(r.cd, 1) ** 0.78)).toFixed(2) });
    if (!r.b.on || r.b.err || !(r.b.dmg > 0)) weak.push(`${id}(${r.n}) ${r.b.err || (r.b.on ? '没伤害' : '放不出')}`); for (const [k, q] of Object.entries(r.m)) { nMod++; if (!q.on || q.err || !(q.dmg > 0)) weak.push(`${id}+${k} ${q.err || (q.on ? '没伤害' : '放不出')}`); }
  }
}
if (TABLE) console.table(rows);
ok(!weak.length, `${nSk} 招、${nMod} 种招 + 效果都放得出来、打得出伤害${weak.length ? '：\n  ' + weak.slice(0, 40).join('\n  ') : ''}`);
/* ---------------- 三、进出和存档 ---------------- */
await open('sword'); await page.evaluate(() => { save.data.job = game.job = openJobs('sword')[0]; game.lvl = 12; });
ok(await page.evaluate(() => /20/.test(fate.why())), '20 级以下进不去，说得出为什么');
await ready(); const before = await page.evaluate(() => { save.write(); return JSON.stringify({ l: save.data.lvl, g: save.data.gold, sk: save.data.skillLv, bar: save.data.skillBar, inv: save.data.inv, eq: save.data.equip, f: save.data.fatigue }); });
await enter();
const st = await page.evaluate(() => ({ lvl: game.lvl, hp: game.player.hpMax, atk: game.player.baseStats.atk, cards: fate.cur.cards.map(c => c.k + fateForeign(c.id)), bar: game.skillBar.filter(Boolean).length, rar: fate.cur.cards.every(c => c.r < 2) }));
ok(st.lvl === 50 && st.hp === 26000 && st.atk === 18000 && st.bar === 0 && st.cards.every(c => c === 'skillfalse') && st.rar, '进去以后统一 50 级面板、技能栏清空，第一轮三张都是自己转职的招' + JSON.stringify(st));
// 键盘：攻击键不会误选；方向键选中后攻击键才算；Esc 关不掉
await page.waitForTimeout(400); await page.keyboard.press('KeyX'); await page.waitForTimeout(100); const a0 = await page.evaluate(() => !!fate.cur && fate.cur.sel);
await page.keyboard.press('Escape'); await page.waitForTimeout(150); const a1 = await page.evaluate(() => [menus.top(), menus.isOpen('fatepick')]); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); const want = await page.evaluate(() => fate.cur.cards[1].id); await page.keyboard.press('KeyX'); await page.waitForTimeout(400); const a2 = await page.evaluate(() => [fateSkIds(game.fate), game.fate.init]);
ok(a0 === -1 && a1[0] === 'system' && a1[1] && a2[0][0] === want && a2[1] === 2, '没选中时按攻击键不算数，Esc 只开菜单不关三选一，方向键 + 攻击键选中第二张');
await page.waitForTimeout(500); await page.keyboard.press('KeyR'); await page.waitForTimeout(450); const rr = await page.evaluate(() => game.fate.rr); await page.keyboard.press('Digit3'); await page.waitForTimeout(850); await page.keyboard.press('Digit1'); await page.waitForTimeout(400);   // 新开的三选一 0.7 秒内按的键不算
const s3 = await page.evaluate(() => ({ n: fateSkN(game.fate), bar: game.skillBar.slice(0, 3), top: menus.top(), paused: game.paused, rr: game.fate.rr, foes: ents.filter(e => e.team === 'e').length })); ok(rr === 0 && s3.n === 3 && s3.bar.every(Boolean) && !s3.top && !s3.paused && s3.foes > 0, 'R 重抽一次，数字键直接选，挑满三招就开打');
await page.evaluate(() => { fate.snap(); game.gold += 999; game.player.hp *= 0.5; save.write(); }); const run0 = await page.evaluate(() => JSON.stringify(fate.data().run.sk));
await page.evaluate(() => fate.leave()); await page.waitForFunction(() => game.scene === 'town' && !game.fate && !game.pvpNet); await page.waitForTimeout(500);
const after = await page.evaluate(() => { save.write(); return JSON.stringify({ l: save.data.lvl, g: save.data.gold, sk: save.data.skillLv, bar: save.data.skillBar, inv: save.data.inv, eq: save.data.equip, f: save.data.fatigue }); }); ok(after === before, '回城以后等级、金币、技能、物品、装备、疲劳都和进去前一样' + (after === before ? '' : '\n ' + before.slice(0, 300) + '\n ' + after.slice(0, 300)));
await page.evaluate(() => { fate.resume(); }); await page.waitForFunction(() => !!game.fate && game.dungeon); ok(await page.evaluate(r => JSON.stringify(game.fate.sk) === r && game.fate.n === 1 && game.skillBar[0] !== null, run0), '回城再进，从这一层开头接着打，招都在');
// 倒下：用掉一次机会站起来；再倒就结算；倒下那一刻退出去不会多一条命
const dead = await page.evaluate(() => { const p = game.player, D = game.dungeon; game.paused = true; const die = () => { p.invul = 0; p.hp = 0; p.dead = true; step(1 / 60); }; die(); const snap = fate.data().run.lives, s0 = D.state; for (let i = 0; i < 120; i++) step(1 / 60); const s1 = [D.state, p.dead, game.fate.lives, p.hp > 0]; p.invul = 0; die(); const gone = fate.data().run; for (let i = 0; i < 120; i++) step(1 / 60); return { snap, s0, s1, gone, over: D.state, top: menus.top() }; });
ok(dead.snap === 0 && dead.s0 === 'fall' && dead.s1.join() === 'play,false,0,true' && dead.gone === null && dead.over === 'over' && dead.top === 'fateend', '倒下用掉一次机会，再倒就结算；退出去重进不会多一条命');
await page.evaluate(() => { game.paused = false; return fate.back(); }); await page.waitForFunction(() => game.scene === 'town' && !game.fate);
// 审查补的：接着打时血量照存的；倒下以后领主才倒不扣命；身上 50 级以上的真装备不会被脱、不能换；存的一局对不上时不会卡在局里
{ await page.evaluate(() => { game.lvl = 60; const k = Object.keys(ITEMS).find(k => ITEMS[k].kind === 'equip' && ITEMS[k].slot === 'top' && ITEMS[k].lvl >= 55 && ITEMS[k].lvl <= 60 && (!ITEMS[k].cls || ITEMS[k].cls === 'sword')); inv.equip.top = makeItem(k); recalcStats(game.player); save.write(); });
  await enter(); const back = async () => { await page.evaluate(() => { game.paused = false; fate.leave(); }); await page.waitForFunction(() => game.scene === 'town' && !game.fate && save.live); }, again = async () => { await page.evaluate(() => fate.resume()); await page.waitForFunction(() => !!game.fate && game.dungeon instanceof FateRun); };
  const g = await page.evaluate(() => { while (fate.cur) fate.choose(0); const p = game.player; p.hp = Math.round(p.hpMax * 0.3); game.fate.hp = 0.3; fate.snap(); expireOverlevelEquipmentAll(); const w = inv.items.find(it => it.kind === 'equip' && it.slot === 'weapon'); return { top: inv.equip.top && inv.equip.top.lvl, card: gearup.ok(), wear: !!w && inv.wear(w), swap: hasSkill(p, 'wm_swap') }; });
  await back(); await again(); await back(); await again(); const hp = await page.evaluate(() => +(game.player.hp / game.player.hpMax).toFixed(2));
  await back(); await page.evaluate(() => { const R = fate.data().run; R.n = 5; R.lives = 0; R.door = { k: 'boss', src: FATE_BOSS[FATE.seg(5)][0], seed: 5 }; }); await again();
  const m = await page.evaluate(() => { game.paused = true; const D = game.dungeon, p = game.player, st = () => { game.paused = false; step(1 / 60); game.paused = true; }; for (let i = 0; i < 600 && !(D.boss && D.state === 'play' && !bossIntro.frozen()); i++) st();
    p.invul = 0; p.hp = 0; p.dead = true; st(); const b = D.boss; b.hp = 0; killEnt(b, p, {}); for (let i = 0; i < 400 && !fate.cur; i++) st(); return { st: D.state, run: !!fate.data().run, lives: game.fate.lives, pick: fate.cur && fate.cur.kind, dead: p.dead }; });
  await page.evaluate(() => { fate.cur = null; menus.closeAll(); }); await back(); const top = await page.evaluate(() => inv.equip.top && inv.equip.top.lvl);
  await page.evaluate(() => { fate.data().run.sk.no_such_skill = { lv: 1, mods: [] }; fate.resume(); }); await page.waitForTimeout(800); const bad = await page.evaluate(() => [!!game.fate, game.pvpNet, save.live, !!fate.data().run]);
  ok(g.top >= 55 && !g.card && !g.wear && !g.swap && top >= 55 && hp === 0.3 && m.st === 'play' && m.run && m.lives === 0 && m.pick === 'rule' && !m.dead && bad.join() === 'false,false,true,false', '接着打血量照旧；倒下后领主才倒不扣命；高等级真装备不脱不换；存档对不上时不卡住' + JSON.stringify({ g, hp, m, top, bad }));
  await page.evaluate(() => { game.lvl = 30; recalcStats(game.player); save.write(); }); }
// 键盘和误点：入口窗回车开局；系统菜单盖着时点不到露出来的牌；商人窗方向键 + 回车买、Esc 只开菜单不丢商店；结算窗回车“再来一局”不偷偷加刻度
{ await page.evaluate(() => { const F = fate.data(); F.run = null; F.heat = 3; menus.open('fate'); }); await page.waitForTimeout(900); await page.keyboard.press('Enter');
  await page.waitForFunction(() => menus.top() === 'fatepick'); await page.waitForTimeout(800); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const bx = await page.locator('.fpk .fcard').nth(2).boundingBox(); await page.mouse.click(bx.x + 10, bx.y + bx.height / 2); await page.waitForTimeout(250);
  const k1 = await page.evaluate(() => [game.fate.heat, menus.isOpen('fatepick'), fateSkN(game.fate)]); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => { while (fate.cur) fate.choose(0); const D = game.dungeon, R = game.fate; menus.closeAll(); game.paused = false; R.n = 5; D.transition = null; D.enter(fate.room(R, 5, { k: 'shop', src: fate.map(R, 5), seed: 385 }), 'left'); R.gold = 300; });
  await page.waitForFunction(() => menus.top() === 'fateshop'); await page.waitForTimeout(900); await page.keyboard.press('Enter'); await page.waitForTimeout(450); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter'); await page.waitForTimeout(450);
  const k2 = await page.evaluate(() => fate.shop.filter(g => g.sold).length); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  const k3 = await page.evaluate(() => [menus.top(), !!fate.shop, game.dungeon.doorsOpen]); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => { menus.closeAll(); game.fate.heat = 1; fate.end(true); }); await page.waitForTimeout(900); await page.keyboard.press('Enter');
  await page.waitForFunction(() => menus.top() === 'fatepick' && game.fate && game.fate.n === 1, null, { timeout: 30000 }); const k4 = await page.evaluate(() => game.fate.heat);
  ok(k1.join() === '3,true,0' && k2 === 2 && k3.join() === 'system,true,false' && k4 === 1, '入口窗回车开局、系统菜单盖着点不到牌、商人能用键盘买且 Esc 不丢商店、结算回车再来一局刻度不变' + JSON.stringify({ k1, k2, k3, k4 }));
  await page.evaluate(() => { fate.cur = null; menus.closeAll(); fate.giveUp(); game.paused = false; return fate.back(); }); await page.waitForFunction(() => game.scene === 'town' && !game.fate); }
// 每周奖励
const pz = await page.evaluate(() => { const F = fate.data(), g0 = game.gold; F.best = 10; F.got = []; const a = FATE_PRIZES.map(P => fate.claim(P)), b = fate.claim(FATE_PRIZES[0]), g = game.gold - g0; F.wk = '旧的一周'; const N = fate.data(); return { a, b, g, best: N.best, got: N.got.length, top: typeof N.top }; });
ok(pz.a.join() === 'true,true,false,false' && !pz.b && pz.g === 22000 && pz.best === 0 && pz.got === 0, '每周奖励：打到第 10 层能领前两档，各领一次，换周清零');
/* ---------------- 四、从第 1 层走到第 20 层（不掉血，看有没有卡住的层、报错） ---------------- */
for (const [cls, j] of [['mage', 1], ['gun', 3]]) {
  await open(cls); await ready(await page.evaluate(i => openJobs(save.data.cls)[i], j)); await page.evaluate(() => { FATE.hp[0] *= 0.35; }); await enter(); await page.evaluate(pilot); const s = await flyAll(true);
  const r = await page.evaluate(() => ({ win: fate.res && fate.res.win, n: ROOMS.length, kinds: [...new Set(ROOMS.map(r => r.k))], heat: fate.data().heat, best: fate.data().best, run: fate.data().run, ach: (achData() || { c: {} }).c.fateWin, src: new Set(ROOMS.map(r => r.src)).size })); ok(s === 'over' && r.win && r.n === 20 && r.heat === 1 && r.best === 20 && r.run === null && r.ach === 1 && r.src >= 18, `${cls} 二十层走完：${r.kinds.length} 种房间、${r.src} 张不同的图，刻度 1 开放${s === 'over' ? '' : '：' + s}`);
  await page.evaluate(() => { bot.on = false; input.virt = {}; game.paused = false; }); await page.waitForTimeout(300); await page.screenshot({ path: `test/shots/fate_end_${cls}.png` }); await page.click('.fend [data-home]'); await page.waitForFunction(() => game.scene === 'town' && menus.isOpen('fate')); await page.waitForTimeout(400); await page.screenshot({ path: 'test/shots/fate_town.png' });
}
/* ---------------- 五、手机：点一下选中，再点一下确认 ---------------- */
{ const cx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), pg = await cx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.goto(URL_BASE + '?town&mute&fresh&cls=fighter'); await pg.waitForFunction(() => window.__READY, null, { timeout: 60000 });
  await pg.evaluate(() => { save.data.job = game.job = openJobs('fighter')[0]; game.lvl = 30; save.write(); fate.start(0); }); await pg.waitForFunction(() => menus.top() === 'fatepick'); await pg.waitForTimeout(700);
  const box = await pg.evaluate(() => [...document.querySelectorAll('.fcard')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })); await pg.screenshot({ path: 'test/shots/fate_phone.png' });
  await pg.tap('.fcard[data-i="1"]'); const t1 = await pg.evaluate(() => [fate.cur.sel, fateSkN(game.fate)]); await pg.tap('.fcard[data-i="1"]'); await pg.waitForTimeout(200); const t2 = await pg.evaluate(() => fateSkN(game.fate));
  ok(box.length === 3 && box.every(b => b[0] >= 0 && b[1] >= 0 && b[2] <= 844 && b[3] <= 390) && t1.join() === '1,0' && t2 === 1 && !errs.length, '手机：三张牌都在屏幕里，点一下选中、再点一下拿走' + (errs.length ? errs[0] : '')); await cx.close(); }
const L0 = logs.flat().filter(l => l.type === 'pageerror'); ok(!L0.length, '没有页面报错' + (L0.length ? '：' + L0.slice(0, 3).map(l => l.text.slice(0, 200)).join('；') : ''));
await browser.close(); console.log(`${nAll - nBad}/${nAll}`); process.exit(nBad ? 1 : 0);
