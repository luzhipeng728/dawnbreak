// 闯塔（docs/TOWER.md）：窗口、进塔、赢输、落盘、规则、换打法、回城、打法真的不同、不影响练习赛
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let pass = 0, fail = 0; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, d === '' ? '' : JSON.stringify(d).slice(0, 500)); };
const W = (f, a, t = 30000) => page.waitForFunction(f, a ?? null, { timeout: t });
const tabs = () => page.evaluate(() => [...document.querySelectorAll('.duelwin .itab')].map(t => t.textContent + (t.classList.contains('on') ? '*' : '')).join(' '));
const fightOn = n => W(k => tower.n === k && tower.state === 'fight' && duel.state === 'fight' && duel.guardT <= 0, n);
const win = async () => { await page.evaluate(() => { duel.b.hp = 0; duel.b.dead = true; }); await W(() => tower.state === 'end'); };
const disk = () => page.evaluate(() => { const d = JSON.parse(localStorage.getItem(save.key)); return d.chars[d.cur].tower || null; });
try {
  await page.goto(URL_BASE + '?town&cls=sword&job=blade&lv=30&mute'); await W(() => window.__READY && game.scene === 'town', null, 90000); await page.waitForTimeout(800);
  // ---- 窗口 ----
  const before = await page.evaluate(() => { save.write(); window.netKitBar = netDuel.kit().bar; return { quick: JSON.stringify(inv.quick), gold: game.gold ?? save.data.gold, bag: inv.items.length, lv: game.lvl }; });
  await page.evaluate(() => menus.open('duel')); await page.waitForTimeout(250);
  const t0 = await tabs(); const c0 = await page.evaluate(() => ({ n: document.querySelectorAll('.twc').length, lock: document.querySelectorAll('.twc.lock').length, boss: document.querySelectorAll('.twc.boss').length }));
  ok(/闯塔\*/.test(t0) && c0.n === 15 && c0.lock === 14 && c0.boss === 3, '没登录时窗口停在闯塔页：15 层，只开第 1 层，3 个守层人', [t0, c0]);
  await page.evaluate(() => [...document.querySelectorAll('.duelwin .itab')].find(t => t.textContent.startsWith('练习')).click()); await page.waitForTimeout(120);
  const t1 = await page.evaluate(() => ({ tw: tower.box.hidden, vis: [...document.querySelectorAll('.duelwin .btn.big')].filter(b => b.offsetParent).map(b => b.textContent) })); ok(t1.tw && t1.vis.length >= 1 && !t1.vis.some(x => /挑战第/.test(x)), '切到练习赛：闯塔页收起，练习赛按钮还在', [await tabs(), t1]);
  await page.evaluate(() => [...document.querySelectorAll('.duelwin .itab')].find(t => t.textContent === '闯塔').click()); await page.waitForTimeout(120);
  await page.evaluate(() => tower.enter(5)); ok(await page.evaluate(() => tower.state === 'none' && game.scene === 'town'), '没打过前面的层不能跳');
  // ---- 第 1 层：赢 ----
  await page.click('.duelwin button:has-text("挑战第 1 层")'); await fightOn(1);
  const f1 = await page.evaluate(() => ({ same: duel.a.hpMax === duel.b.hpMax, sty: duel.b.brain.style, br: duel.b.brain instanceof StyleBrain, nm: duel.b.name, live: save.live, bar: game.skillBar.filter(Boolean).length, all: new Set([...netKitBar, ...aiKit('sword', tower.kit.job).bar].filter(Boolean)).size }));
  ok(f1.same && f1.br && f1.sty === 'rush' && f1.nm === '石头' && !f1.live, '进塔：双方血一样多，对手用抢攻打法，存档停写', f1); ok(f1.bar > 2 && f1.bar === Math.min(14, f1.all), '新角色只会两招：空着的技能格补上了本职业的技能', [f1.bar, f1.all]);
  await win(); const r1 = await page.evaluate(() => ({ r: tower.res, f: save.data.tower.f, s: save.data.tower.s[1], a: save.data.ach && save.data.ach.c.tower, btn: [...document.querySelectorAll('.twend .btn')].map(b => b.textContent) })); const d1 = await disk();
  ok(r1.r.win && r1.f === 1 && r1.s === 3 && r1.a === 1, '赢：记下第 1 层、3 颗星、成就计数', r1); ok(d1 && d1.f === 1 && d1.s[1] === 3, '赢的那一刻就写进了存档', d1);
  await page.waitForTimeout(700); await page.keyboard.press('KeyX'); await fightOn(2); ok(true, '按攻击键直接上第 2 层');
  // ---- 第 2 层：输 ----
  await page.evaluate(() => { duel.a.hp = 0; duel.a.dead = true; }); await W(() => tower.state === 'end');
  const r2 = await page.evaluate(() => ({ win: tower.res.win, f: save.data.tower.f, txt: document.querySelector('.twend').textContent })); ok(!r2.win && r2.f === 1 && /怎么打/.test(r2.txt), '输：进度不动，告诉你它的打法和怎么打', r2);
  await page.waitForTimeout(700); await page.click('.twend button:has-text("再打一次")'); await fightOn(2); ok(true, '点「再打一次」还是第 2 层');
  // ---- 三条规则 ----
  const jump = async n => { await page.evaluate(n => { tower.state = 'end'; tower.go(n); }, n); await fightOn(n); };
  await jump(5); ok(await page.evaluate(() => duel.b.burning && duel.b.buffs.burn_mode.atk === 0.15 && !duel.a.burning), '第 5 层：对手一上来就是燃斗');
  await jump(10); ok(await page.evaluate(() => { const aw = p => barOf(p).filter(id => id && SKILLS[id].awaken).every(id => !(p.cool[id] > 0)); return !Object.keys(duel.a.cool).length && aw(duel.b) && barOf(duel.b).some(id => id && SKILLS[id].awaken); }), '第 10 层：双方的大招开局就能用');
  await jump(15);
  const ph = await page.evaluate(async () => { const o = [duel.b.brain.style], t0 = duel.timer; duel.b.hp = duel.b.hpMax * 0.6; tower.tick(); o.push(duel.b.brain.style); duel.b.hp = duel.b.hpMax * 0.3; tower.tick(); o.push(duel.b.brain.style); return { o, t0 }; });
  ok(ph.o.join() === 'counter,zone,rush' && ph.t0 <= 75 && ph.t0 > 60, '第 15 层：75 秒，每掉三分之一血换一种打法', ph);
  await page.evaluate(() => { duel.a.hp = duel.a.hpMax; duel.b.hp = 10; duel.a.invul = 99; duel.b.invul = 99; duel.timer = 0.05; }); await W(() => tower.state === 'end'); ok(await page.evaluate(() => !tower.res.win && tower.res.timeup), '第 15 层：时间到没打倒就算输（哪怕血比它多）', await page.evaluate(() => tower.res));
  // ---- 回城 ----
  await page.evaluate(() => { menus.open('system'); [...document.querySelectorAll('.sysmenu .btn')].find(b => b.textContent.includes('离开决斗场')).click(); }); await W(() => game.scene === 'town' && save.live); await page.waitForTimeout(400);
  const af = await page.evaluate(() => ({ quick: JSON.stringify(inv.quick), gold: game.gold ?? save.data.gold, bag: inv.items.length, lv: game.lvl, pvp: game.pvp, duel: !!game.duel, st: tower.state, f: save.data.tower.f, end: !!document.querySelector('.twend') }));
  ok(af.quick === before.quick && af.gold === before.gold && af.bag === before.bag && af.lv === before.lv && !af.pvp && !af.duel && af.st === 'none' && !af.end && af.f === 1, '回城：物品、金币、快捷栏、等级都没变，进度还在', af);
  await page.evaluate(() => menus.open('duel')); await page.waitForTimeout(200); ok(await page.evaluate(() => tower.sel === 2 && !!document.querySelector('.twc.sel.now')), '再打开窗口：停在该打的第 2 层');
  // ---- 打法真的不一样（同一个职业、同样难度，只换打法） ----
  await page.goto(URL_BASE + '?duel=sword&vs=gun&job=blade&vsjob=ranger&auto&ai=2&mute'); await W(() => window.__READY && game.duel, null, 90000);
  const sty = await page.evaluate(() => {
    game.paused = true; const R = {}; let s = 7; const r0 = Math.random; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (const k of Object.keys(AI_STYLES)) { let d = 0, n = 0; for (let g = 0; g < 3; g++) { duel.start({ a: 'sword', ja: 'blade', b: 'gun', jb: 'ranger', lv: DUEL_CFG.lv, ai: 2, auto: true, theme: 'ruinsDark' }); const a = duel.a, b = duel.b; b.brain = new StyleBrain(b, 2, k); a.control = null; a.brain = null; a.hp = a.hpMax = 1e9;
      for (let f = 0; f < 60 * 18; f++) { step(1 / 60); if (duel.state === 'fight' && !(duel.guardT > 0) && b.free) { d += Math.abs(a.x - b.x); n++; } } } R[k] = Math.round(d / n); }
    Math.random = r0; const same = [1, 2, 3].every(l => JSON.stringify(aiLevelMix(l)) === JSON.stringify(AI_LEVELS[l])); duel.start({ a: 'sword', ja: 'blade', b: 'gun', jb: 'ranger', lv: DUEL_CFG.lv, ai: 2, auto: false, theme: 'ruinsDark' });
    return { R, same, prac: duel.b.brain instanceof StyleBrain };
  });
  ok(sty.R.rush < sty.R.counter && sty.R.counter < sty.R.zone && sty.R.rush < sty.R.kite && sty.R.grab < sty.R.counter, '站位不同：抢攻 / 抓取贴身，反击在中间，牵制 / 风筝在远处', sty.R);
  ok(sty.same && !sty.prac, '整数难度和练习赛的一样；练习赛的电脑还是原来的大脑', sty);
} catch (e) { ok(false, '流程中断', String(e && e.stack || e).slice(0, 400)); }
const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '没有页面报错', errs.slice(0, 3));
await browser.close(); console.log(`\n${pass} 通过，${fail} 失败`); process.exit(fail ? 1 : 0);
