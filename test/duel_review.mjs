// 打完决斗的回顾（docs/DUEL_AI.md）：数得对不对（放空被抓、倒地蹲伏、一套几招、连击伤害和屏幕一致）、面板什么时候出、去练一套、联机收到的数据要清洗
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
let pass = 0, fail = 0; const ok = (c, n, d = '') => { c ? pass++ : fail++; console.log((c ? '✓ ' : '✗ ') + n, c || d === '' ? '' : JSON.stringify(d).slice(0, 600)); };
const W = (f, a, t = 60000) => page.waitForFunction(f, a ?? null, { timeout: t });
try {
  await page.goto(URL_BASE + '?duel=sword&vs=gun&job=blade&vsjob=ranger&ai=2&mute', { waitUntil: 'commit' }); await W(() => window.__READY && game.duel, null, 90000);
  await page.evaluate(() => {
    game.paused = true; window.toastMsg = () => {};
    window.ready = (auto = false) => { duel.start({ a: 'sword', ja: 'blade', b: 'gun', jb: 'ranger', lv: DUEL_CFG.lv, ai: 2, auto, theme: 'ruinsDark' }); for (const p of [duel.a, duel.b]) { p.brain = null; p.pad = new Pad(); p.control = () => {}; } for (let i = 0; i < 300 && (duel.state !== 'fight' || duel.guardT > 0); i++) step(1 / 60); duel.guardT = 0; duel.a.cool = {}; duel.b.cool = {}; duel.a.invul = duel.b.invul = 0; };
    window.poke = (p, t) => { p.act = { basic: true, hits: [] }; applyHit(p, t, { dmg: 0.2, knock: 40, sure: true, heavy: true }); p.act = null; };   // 用普攻碰一下
    window.until = (f, n = 300) => { let i = 0; while (i < n && !f()) { step(1 / 60); i++; } return f(); };
    window.settle = () => { for (const p of [duel.a, duel.b]) until(() => p.free); for (let i = 0; i < 10; i++) step(1 / 60); };
  });
  // ---- 放空以后被抓 ----
  const cg = await page.evaluate(() => {
    ready(); const a = duel.a, b = duel.b, id = barOf(a).find(s => s && SKILLS[s].ai && SKILLS[s].ai.kind === 'launch'); b.x = a.x + 500; a.face = -1; castSkill(a, id);
    const o = { id, act: a.st === 'act' }; o.miss = until(() => review.A[0] && review.A[0].miss, 120); o.wh = review.S[0].wh; poke(b, a); o.c = { ...review.S[0].caught }; settle();
    // 站着挨打不算被抓；自己起手阶段被打断也不算放空
    poke(b, a); settle(); a.cool = {}; castSkill(a, id); step(1 / 60); a.interrupt(); a.setState('hit'); a.stun = 0.3; poke(b, a); settle(); o.c2 = { ...review.S[0].caught }; o.wh2 = review.S[0].wh; return o;
  });
  ok(cg.act && cg.miss && cg.wh === 1 && cg.c[cg.id] === 1, '技能放空、还没收住就挨打：算放空被抓 1 次', cg); ok(cg.wh2 === 1 && cg.c2[cg.id] === 1, '站着挨打、起手就被打断：都不算放空被抓', cg);
  // ---- 打中了就不算放空；连击伤害和屏幕上的计数一致 ----
  const hit = await page.evaluate(() => {
    ready(); const a = duel.a, b = duel.b, id = barOf(a).find(s => s && SKILLS[s].ai && SKILLS[s].ai.kind === 'launch'); a.x = b.x - 50; a.y = b.y; a.face = 1; castSkill(a, id); let top = 0; for (let i = 0; i < 240; i++) { step(1 / 60); top = Math.max(top, game.comboDmg / b.hpMax * 100); }
    const S = review.S[0]; return { id, wh: S.wh, sets: S.sets, steps: S.steps, best: S.best, top, mine: review.top[0], by: Object.keys(S.by), other: review.S[1].sets };
  });
  ok(hit.wh === 0 && hit.sets === 1 && hit.steps === 1 && hit.by[0] === hit.id && hit.other === 0, '打中一招：一套、一招、没放空，记在打的人头上', hit); ok(hit.top > 0 && Math.abs(hit.top - hit.mine) < 0.01, '最高连击伤害和屏幕上的「伤害 x%」是同一个数', hit);
  // ---- 晚一会儿才炸的算在放它的那一招上；回调里补打的不重复算；霸体放空被连着打只算一次 ----
  const lt = await page.evaluate(() => {
    ready(); const a = duel.a, b = duel.b; a.x = b.x - 60; a.y = b.y; const hp0 = b.hp; castSkill(a, 'upslash'); const tok = a.act; game.after(0, () => {}); let late = null; a.act.onX = 1; rvE = a; game.after(0.9, () => { applyHit(a, b, { dmg: 0.3, sure: true, onHit: () => applyHit(a, b, { dmg: 0.2, sure: true }, { proj: true }) }, { proj: true }); }); rvE = null; a.act = null; a.setState('idle'); b.invul = 0; for (let i = 0; i < 100; i++) step(1 / 60);
    const S = review.S[0], o = { by: Object.keys(S.by), dmg: Math.round(S.dmg), lost: Math.round(hp0 - b.hp) };
    ready(); const id = barOf(a).find(s => s && SKILLS[s].ai && SKILLS[s].ai.kind === 'launch'); duel.b.x = duel.a.x + 500; duel.a.face = -1; castSkill(duel.a, id); until(() => review.A[0] && review.A[0].miss, 120); duel.a.superArmor = 9; for (let k = 0; k < 4; k++) { poke(duel.b, duel.a); for (let i = 0; i < 2; i++) step(1 / 60); } o.sa = review.S[0].caught[id]; o.sets = review.S[1].sets; return o;
  });
  ok(lt.by.join() === 'upslash' && lt.dmg === lt.lost, '晚爆的伤害算在放它的那一招上，总数和掉的血一致', lt); ok(lt.sa === 1 && lt.sets === 0, '霸体放空被连着打几下：只算被抓一次、算同一套', lt);
  // ---- 倒地 / 蹲下 ----
  const dn = await page.evaluate(() => {
    ready(); const a = duel.a, b = duel.b; a.x = b.x - 300; applyHit(b, a, { dmg: 0.1, down: true, knock: 40, sure: true }); until(() => a.st === 'down'); settle(); const g = () => { const s = review.S[0]; return [s.down, s.rdy, s.tech]; }, o1 = g();
    const go = () => { a.invul = 0; applyHit(b, a, { dmg: 0.1, down: true, knock: 40, sure: true }); until(() => a.st === 'down'); settle(); return g(); };
    a.control = (e, dt) => { if (e.st === 'down' && e.stT > 0.1) e.pad.tap('jump'); e.pad.frame(game.t); playerControl(e, dt); }; const o2 = go(), cd = a.reboundCd, o3 = go(); return { o1, o2, cd, o3 };
  });
  ok(dn.o1.join() === '1,1,0', '被打倒没蹲：倒地 1、能蹲 1、蹲下 0', dn); ok(dn.o2.join() === '2,2,1', '倒地后按跳跃：蹲下 1', dn); ok(dn.cd > 5 && dn.o3.join() === '3,2,1', '蹲伏在冷却：这次倒地不算「能蹲没蹲」', dn);
  // ---- 面板：练习赛当场出，再来一局就收起，从头数；电脑互打不出 ----
  const pn = await page.evaluate(() => {
    const el = () => [...document.querySelectorAll('.rvend')]; ready(); duel.a.hp = 1; applyHit(duel.b, duel.a, { dmg: 3, sure: true }); until(() => duel.state === 'result', 600); const o = { st: duel.state, n: el().length, txt: el()[0] ? el()[0].textContent : '', win: review.last && review.last.win, vis: el()[0] ? el()[0].getBoundingClientRect().bottom <= innerHeight : false };
    ready(); o.n2 = el().length; o.s = review.S[1].sets + review.S[0].down; ready(true); duel.a.hp = 1; applyHit(duel.b, duel.a, { dmg: 3, sure: true }); until(() => duel.state === 'result', 600); o.n3 = el().length; return o;
  });
  ok(pn.n === 1 && pn.win === false && pn.vis && /一套平均接几招/.test(pn.txt) && /倒地/.test(pn.txt), '练习赛打完：面板当场出现，没有超出屏幕', pn); ok(pn.n2 === 0 && pn.s === 0, '再来一局：面板收起，从零开始数', pn); ok(pn.n3 === 0, '电脑互打不出面板', pn);
  // ---- 挑哪几句说 ----
  const tp = await page.evaluate(() => {
    const side = o => ({ avg: 2, sets: 5, best: { n: 2, pct: 10, name: 'x' }, top: 10, wh: 0, caught: 0, cid: '', cn: 0, down: 0, rdy: 0, tech: 0, otg: 0, ...o }), v = (me, it, top) => ({ win: false, draw: false, cls: 'sword', job: 'blade', foe: 'x', me: side(me), it: side(it), top: top || null }), id = barOf(duel.a).find(Boolean);
    return { none: review.tips(v({}, {})).length, caught: review.tips(v({ caught: 3, wh: 5, cid: id, cn: 2 }, {})), otg: review.tips(v({ down: 4, rdy: 3, tech: 1, otg: 20 }, {})), teched: review.tips(v({ down: 4, rdy: 1, tech: 1, otg: 0 }, {})).length, avg: review.tips(v({ avg: 1.2 }, { avg: 3 })), many: review.box(v({ caught: 3, wh: 5, cid: id, down: 4, rdy: 3, otg: 20, avg: 1.2 }, { avg: 3 }, { id: 'X', n: 9, pct: 30 })).querySelectorAll('.rvt').length, name: SKILLS[id].name };
  });
  ok(tp.none === 0 && tp.teched === 0, '没什么可说的就不说', tp); ok(tp.caught[0][0].includes(tp.name) && /有 2 次倒地能蹲没蹲/.test(tp.otg[0][0]) && /1\.2 招/.test(tp.avg[0][0]), '放空 / 没蹲 / 连招断得早，各说各的', tp); ok(tp.many === 2, '问题再多也只说最要紧的两条', tp.many);
  // ---- 联机收到的数据要清洗 ----
  const sf = await page.evaluate(() => { const bad = rvSafe({ win: 1, me: { avg: 'x', caught: 1e99, cid: '__proto__', best: { name: '<img src=x onerror=1>'.repeat(20) } }, it: null, top: { id: 'nope', n: 1, pct: 2 }, evil: 1 }, '<b>a</b>'.repeat(9)), el = review.box(bad); return { bad, img: el.querySelectorAll('img').length, n: rvSafe(null), s: rvSafe('x') }; });
  ok(sf.bad.me.avg === 0 && sf.bad.me.caught === 9999 && sf.bad.me.cid === '' && sf.bad.me.best.name.length <= 80 && sf.bad.foe.length <= 24 && sf.bad.top === null && !('evil' in sf.bad) && !sf.img && sf.n === null && sf.s === null && sf.bad.away === true, '对方发来的怪数据不会弄坏页面', sf);
  // ---- 闯塔：结算面板里有对比，点「去练一套」真的进连招练习；回城后决斗场窗口能翻 ----
  await page.goto(URL_BASE + '?town&mute&fresh&cls=sword&lv=40&job=berserker', { waitUntil: 'commit' }); await W(() => window.__READY && game.player && game.scene === 'town', null, 90000); await page.waitForTimeout(500);
  ok(await page.evaluate(() => { menus.open('duel'); const n = document.querySelectorAll('.rvlast').length; menus.closeAll(); return n === 0; }), '还没打过：窗口里没有「上一局」');
  await page.evaluate(() => tower.enter(1)); await W(() => tower.state === 'fight' && duel.state === 'fight'); await page.evaluate(() => { duel.guardT = 0; duel.a.hp = 1; applyHit(duel.b, duel.a, { dmg: 3, sure: true }); }); await W(() => tower.state === 'end');
  const tw = await page.evaluate(() => { const e = document.querySelector('.twend'), r = e.getBoundingClientRect(); return { n: e.querySelectorAll('.rvbox').length, end: document.querySelectorAll('.rvend').length, inb: r.top >= 0 && r.bottom <= innerHeight, btn: [...e.querySelectorAll('.rvbox .btn')].map(x => x.textContent) }; });
  ok(tw.n === 1 && tw.end === 0 && tw.inb && tw.btn.length === 1 && /去练一套/.test(tw.btn[0]), '闯塔输了：对比在结算面板里，只有一份，没超出屏幕', tw);
  await page.click('.twend .rvbox .btn'); await W(() => lab.state === 'on'); ok(await page.evaluate(b => b.includes(lab.C.name), tw.btn[0]), '点「去练一套」进了那一套的连招练习');
  await page.evaluate(() => lab.exit ? lab.exit() : lab.back()); await W(() => game.scene === 'town' && !game.duel && lab.state === 'none');
  const wn = await page.evaluate(() => { menus.open('duel'); const t = document.querySelector('.rvlast'), b = t && t.nextElementSibling, o = { t: t && t.textContent, hid: b && b.hidden }; if (t) { t.click(); o.open = !b.hidden; } menus.closeAll(); return o; });
  ok(wn.t && /输给了/.test(wn.t) && wn.hid === true && wn.open === true, '回城后：窗口里有「上一局」，点开能看', wn);
  // ---- 矮屏手机：打赢的面板再高也能点到「下一层」；塔判的输赢和回顾一致 ----
  await page.setViewportSize({ width: 640, height: 300 }); await page.evaluate(() => tower.enter(1)); await W(() => tower.state === 'fight' && duel.state === 'fight'); await page.evaluate(() => { duel.guardT = 0; duel.b.hp = 0; duel.b.dead = true; duel.a.hp = 0; duel.a.dead = true; }); await W(() => tower.state === 'end');
  const sm = await page.evaluate(() => { const e = document.querySelector('.twend'), r = e.getBoundingClientRect(), b = e.querySelector('.twbt .btn').getBoundingClientRect(); return { top: r.top, bot: r.bottom, h: innerHeight, btn: [b.top, b.bottom], same: review.last.win === tower.res.win && !review.last.draw, win: tower.res.win }; });
  ok(sm.top >= 0 && sm.bot <= sm.h && sm.btn[0] >= 0 && sm.btn[1] <= sm.h, '300 高的屏幕：结算面板没超出，按钮看得见', sm); ok(sm.same, '同归于尽：回顾跟塔判的输赢一致', sm);
  await page.setViewportSize({ width: 1280, height: 720 }); await page.evaluate(() => tower.back()); await W(() => game.scene === 'town' && !game.duel);
  // ---- 排位 / 好友决斗：回城提一句，只提一次；窗口第一次打开直接展开 ----
  const aw = await page.evaluate(() => { const L = [], c0 = chat.add; chat.add = function (m) { L.push(m.text || ''); return c0.call(this, m); }; review.last = { ...review.last, away: true, told: false, seen: false, foe: '阿强' }; bus.emit('sceneEnter', {}); bus.emit('sceneEnter', {}); chat.add = c0; menus.open('duel'); const b = document.querySelector('.rvlast').nextElementSibling, a = b.hidden; menus.closeAll(); menus.open('duel'); const b2 = document.querySelector('.rvlast').nextElementSibling.hidden; menus.closeAll(); return { n: L.filter(t => /回顾/.test(t)).length, key: L.some(t => /按 P 打开/.test(t)), a, b2 }; });
  ok(aw.n === 1 && aw.key && aw.a === false && aw.b2 === true, '排位回城：聊天里提一句，窗口第一次打开时展开着', aw);
  const errs = logs.filter(l => l.type === 'pageerror'); ok(!errs.length, '没有页面报错', errs.slice(0, 3));
} catch (e) { ok(false, '异常：' + (e.stack || e)); }
await browser.close(); console.log(`${pass}/${pass + fail} 通过`); process.exit(fail ? 1 : 0);
