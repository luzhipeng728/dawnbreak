// 61~70 级装备（第四批第 9 轮）：随机史诗只掉接近等级的、61~70 每种武器都有史诗、五种材质 Lv70 套装的打法效果、团本三件装备的技能命中增伤、图标
import { launch, URL_BASE } from './lib.mjs';
let fail = 0; const ok = (c, m, x = '') => { console.log(c ? '  ✓' : '  ✗', m, x); if (!c) fail++; };
const { browser, page, logs } = await launch({ width: 1280, height: 720 });
await page.goto(`${URL_BASE}?test&cls=sword&mobs=0&mute&fresh`); await page.waitForFunction(() => window.__READY && game.player, null, { timeout: 60000 }); await page.waitForTimeout(500);
const ev = (f, a) => page.evaluate(f, a);

// 1. 随机史诗：每个职业 / 转职、每个等级，掉的都在 等级 −10 ~ +3 之间；某个部位这段里一件都没有，补的是这个部位低于下限的最高一档（5 级以内）；只要以前能掉的部位，现在也能掉
const W = await ev(() => {
  game.paused = true; const p = game.player, c0 = p.cls, j0 = game.job, bad = [], miss = [], thin = []; let n = 0;
  for (const cls of openClasses()) for (const job of [null, ...openJobs(cls)]) {
    p.cls = cls; game.job = job;
    for (let lv = 5; lv <= 72; lv++) {
      const pool = epicPool(lv), lo = lv - EPIC_BELOW, inWin = pool.filter(E => E.lvl >= lo), slotsIn = new Set(inWin.map(E => E.slot)); n += pool.length;
      for (const E of pool) if (E.lvl > lv + 3 || (E.lvl < lo && slotsIn.has(E.slot))) bad.push(`${cls}/${job || '-'} Lv${lv} ${E.key}@${E.lvl}`);
      const old = new Set(EPICS.filter(E => { const D = ITEMS[E.key]; return D && E.lvl <= lv + 3 && (!E.cls || E.cls === cls) && wtypeJobOk(D.wtype, job) && !D.noDrop && !D.abyss; }).map(E => E.slot));
      const now = new Set(pool.map(E => E.slot)); for (const s of old) if (!now.has(s)) miss.push(`${cls}/${job || '-'} Lv${lv} ${s}`);
      if (new Set(pool.map(E => E.key)).size < 4) thin.push(`${cls}/${job || '-'} Lv${lv}`);
    }
  }
  const s = []; p.cls = c0; game.job = j0; const P40 = new Set(epicPool(40).map(E => E.key)); for (let i = 0; i < 400; i++) { const it = rollEpic(40); if (it) s.push(it.key); }
  game.paused = false;
  return { bad, miss, thin, n, roll: s.length === 400 && s.every(k => P40.has(k)) };
});
ok(!W.bad.length && W.roll, `随机史诗都在 等级 −10 ~ +3（补缺的部位除外，掉落池共 ${W.n} 件次）`, W.bad.slice(0, 6).join('；') + (W.roll ? '' : ' rollEpic 掉了池子外的'));
ok(!W.miss.length && !W.thin.length, '以前能掉的部位现在都还能掉，每个等级至少 4 种', W.miss.concat(W.thin).slice(0, 8).join('；'));

// 2. 61~70：每种武器都有 61 级以上的史诗；五种材质各一套 Lv70 五件套；新东西的文字守规矩、有图标
const C = await ev(() => {
  const E = [], eq = Object.values(ITEMS).filter(D => D.kind === 'equip' && D.rar === 5 && !D.noDrop);
  for (const w in WTYPES) if (!eq.some(D => D.slot === 'weapon' && D.wtype === w && D.lvl > 60)) E.push(`${w} 没有 61 级以上的史诗`);
  const sets = Object.values(SETS).filter(S => /^set_pw_/.test(S.id));
  for (const at of ['cloth', 'leather', 'light', 'heavy', 'plate']) {
    const S = sets.find(S => S.pieces.every(k => ITEMS[k].atype === at));
    if (!S) { E.push(`${at} 没有 Lv70 套装`); continue; }
    const slots = S.pieces.map(k => ITEMS[k].slot).sort().join(',');
    if (slots !== 'belt,bottom,head,shoes,top' || S.pieces.some(k => ITEMS[k].lvl !== 70)) E.push(`${S.id} 部位 / 等级不对：${slots}`);
    if (!S.bonus[5] || !S.bonus[5].proc) E.push(`${S.id} 5 件没有效果`);
  }
  const fresh = Object.keys(ITEMS).filter(k => /^ep_pw_/.test(k) || /^set_pw_/.test(k));
  for (const k of fresh) {
    const D = ITEMS[k], txt = [D.name, D.desc].concat(D.set ? [SETS[D.set].name, ...Object.values(SETS[D.set].bonus).map(b => b.desc)] : []);
    for (const s of txt) { if (/[!！]/.test(s)) E.push(`${k} 感叹号`); if (/[—–]/.test(s)) E.push(`${k} 破折号`); if (/[A-Za-z]/.test(s.replace(/（[^）]*）/g, '').replace(/\b[HM]P\b/g, ''))) E.push(`${k} 英文：${s}`); }
  }
  const noIcon = fresh.filter(k => typeof ASSET_SRC !== 'undefined' && !ASSET_SRC['icon/item_' + k]);
  return { E, n: fresh.length, sets: sets.length, noIcon };
});
ok(!C.E.length, `61~70：25 种武器都有史诗，五种材质各一套 Lv70 五件套（能源中心史诗共 ${C.n} 件）`, C.E.slice(0, 8).join('；'));
ok(!C.noIcon.length, '新史诗都有图标', C.noIcon.slice(0, 8).join('，'));

// 3. 68 级掉的史诗：大部分是 61 级以上的，新武器 / 套装掉得出来
const D68 = await ev(() => {
  game.paused = true; let hi = 0, n = 0; const seen = new Set();
  for (let i = 0; i < 3000; i++) { const it = rollEpic(68); if (!it) continue; n++; if (ITEMS[it.key].lvl > 60) hi++; seen.add(it.key); }
  game.paused = false;
  return { hi: hi / n, set: [...seen].some(k => /^set_pw_/.test(k)), wep: [...seen].some(k => ['ep_pw_fuse', 'ep_pw_crane', 'ep_pw_quench', 'ep_pw_cable'].includes(k)) };
});
ok(D68.hi > 0.4 && D68.set && D68.wep, `68 级掉的史诗 ${Math.round(D68.hi * 100)}% 是 61 级以上，新套装 / 新武器都掉得出来`);

// 4. 打法效果：先确认伤害事件带上了"背后 / 浮空 / 技能"，再逐套穿上验
const R = await ev(() => {
  game.paused = true; window.toastMsg = () => {}; const p = game.player, out = {};
  game.lvl = 70; p.lv = 70;
  const m = spawnMonster(Object.keys(MON).find(k => MON[k].hp && !MON[k].boss) || 'goblin', p.x + 120, p.y, { lvl: 70 });
  m.hpMax = m.hp = 1e9; m.face = 1; p.x = m.x - 100; p.face = 1;
  const evs = []; const off = bus.on('playerHit', e => evs.push({ ...e, air: e.target.st === 'air' || e.target.z > 2 }));
  const reset = () => { m.st = 'idle'; m.z = 0; m.hp = m.hpMax; m.face = 1; m.act = null; p.act = null; };
  reset(); applyHit(p, m, { dmg: 1, sure: true }); const eBack = evs.pop();
  m.face = -1; applyHit(p, m, { dmg: 1, sure: true }); const eFront = evs.pop(); reset();
  m.z = 60; m.st = 'air'; applyHit(p, m, { dmg: 1, sure: true }); const eAir = evs.pop(); reset();
  p.act = { skill: 'test_sk' }; applyHit(p, m, { dmg: 1, sure: true }); const eSk = evs.pop(); reset();
  p.lastSk = 'late_sk'; p.lastSkT = game.t; applyHit(p, m, { dmg: 1, sure: true }); const eLate = evs.pop();
  p.act = { basic: true }; applyHit(p, m, { dmg: 1, sure: true }); const eBasic = evs.pop(); reset(); p.lastSk = null;
  m.z = 60; m.st = 'idle'; applyHit(p, m, { dmg: 1, sure: true }); const eHover = evs.pop(); reset();
  out.flags = { back: !!(eBack && eBack.back), front: !!(eFront && eFront.back), air: !!(eAir && eAir.air), sk: eSk && eSk.sk, late: eLate && eLate.sk, basic: eBasic && eBasic.sk };
  out.hover = (() => { const h0 = 0; return eHover && eHover.target === m; })();
  if (typeof off === 'function') off();
  const wear = keys => { for (const s of SLOTS) delete inv.equip[s]; for (const k of keys) inv.equip[ITEMS[k].slot] = makeItem(k); recalcStats(p); p.buffs = {}; gearRt.cd = {}; gearRt.lastSk = {}; };
  const hit = ctx => { const h0 = m.hp; gearFire('hit', { target: m, dmg: 1000, ...ctx }); return h0 - m.hp; };
  const S = id => SETS[id].pieces;
  // 轮转：不同技能叠层，同一个技能清零
  wear(S('set_pw_cloth'));
  out.setOn = (p.sets || []).find(x => x.id === 'set_pw_cloth');
  gearFire('skill', { id: 'a' }); gearFire('skill', { id: 'b' }); gearFire('skill', { id: 'c' });
  const r3 = p.buffs.gear_pw_rotate; out.rot = { n: r3 && r3.n, dmg: r3 && +r3.dmg.toFixed(2) };
  gearFire('skill', { id: 'c' }); out.rotCut = !p.buffs.gear_pw_rotate;
  // 绕背
  wear(S('set_pw_leather')); out.back = { back: hit({ back: true }), front: hit({}) };
  gearFire('crit', { target: m, dmg: 1000, back: true, crit: true }); out.backRun = !!p.buffs.gear_pw_backrun;
  // 浮空
  wear(S('set_pw_light')); m.z = 60; m.st = 'air'; out.air = { air: hit({}) }; out.wind = p.buffs.gear_pw_wind && p.buffs.gear_pw_wind.n; reset(); out.air.ground = hit({}); m.z = 60; out.air.hover = hit({}); reset();
  // 反击
  wear(S('set_pw_heavy')); gearFire('hurt', { dmg: 10 }); out.rev = p.buffs.gear_pw_revenge && p.buffs.gear_pw_revenge.dmg;
  out.counter = { counter: hit({ counter: true }), plain: hit({}) };
  // 觉醒
  wear(S('set_pw_plate')); const awk = Object.keys(SKILLS).find(k => SKILLS[k].awaken); p.cool = { [awk]: 100 };
  hit({ sk: 'x' }); const c1 = p.cool[awk]; hit({ sk: 'x' }); const c2 = p.cool[awk];
  gearRt.cd = {}; hit({}); const c3 = p.cool[awk]; gearRt.cd = {}; hit({ sk: awk }); const c4 = p.cool[awk]; gearRt.cd = {}; hit({ sk: 'x' }); const c5 = p.cool[awk];
  out.awk = { c1: +c1.toFixed(2), c2: +c2.toFixed(2), c3: +c3.toFixed(2), c4: +c4.toFixed(2), c5: +c5.toFixed(2) };
  gearFire('skill', { id: 'a' }); out.overNo = !p.buffs.gear_pw_overlord;
  gearFire('skill', { id: awk }); const ob = p.buffs.gear_pw_overlord; out.over = ob && { dmg: ob.dmg, taken: ob.taken };
  // 团本三件：技能打中才加
  for (const [k, key, v] of [['raid_si_immateriality_1', 'gear_si_silence', 0.08], ['raid_an_gluttony_1', 'gear_an_devour', 0.06], ['raid_oz_ruin_1', 'gear_oz_ash', 0.08]]) {
    wear([k]); hit({}); const no = !p.buffs[key]; hit({ sk: 'x' }); const b = p.buffs[key];
    (out.raid = out.raid || []).push(`${k}:${no && b && Math.abs(b.dmg - v) < 1e-9 && b.t === 3 ? 'ok' : 'bad ' + JSON.stringify(b)}`);
  }
  wear([]); m.dead = true; m.hp = 0; game.paused = false;
  return out;
});
ok(R.flags.back && !R.flags.front && R.flags.air && R.flags.sk === 'test_sk' && R.flags.late === 'late_sk' && !R.flags.basic, '伤害事件带上了背后 / 浮空 / 技能（延迟命中按 3 秒内最后放的技能，普攻不算）', JSON.stringify(R.flags));
ok(R.setOn && R.setOn.n === 5 && R.rot.n === 3 && R.rot.dmg === 0.12 && R.rotCut, '轮转：三个不同技能叠 3 层 +12%，连着放同一个清零', JSON.stringify({ on: R.setOn, rot: R.rot, cut: R.rotCut }));
ok(R.back.back === 350 && R.back.front === 0 && R.backRun, '绕背：背后打中附加 35%，背后暴击加移速', JSON.stringify(R.back));
ok(R.air.air === 300 && R.air.ground === 0 && R.air.hover === 0 && R.wind === 1, '浮空：打浮空的附加 30% 并叠乘风，地上的、悬在空中没被打飞的不加', JSON.stringify({ ...R.air, wind: R.wind }));
ok(R.rev === 0.3 && R.counter.counter === 400 && R.counter.plain === 0, '反击：挨打后伤害 +30%，打断出招附加 40%', JSON.stringify({ rev: R.rev, ...R.counter }));
ok(R.awk.c1 === 99.7 && R.awk.c2 === 99.7 && R.awk.c3 === 99.7 && R.awk.c4 === 99.7 && R.awk.c5 === 99.4 && R.overNo && R.over && R.over.dmg === 0.25 && R.over.taken === -0.2, '觉醒：技能打中觉醒冷却 -0.3 秒（0.5 秒一次；普攻、觉醒自己打中的不算），只有放觉醒才增伤减伤', JSON.stringify({ awk: R.awk, no: R.overNo, over: R.over }));
ok(R.raid.every(x => x.endsWith(':ok')), '团本三件：技能打中后 3 秒内增伤，普攻不算', R.raid.join(' '));

// 5. 真放技能：轮转跟着实际施放走
const RC = await ev(async () => {
  const p = game.player, ids = Object.values(SKILLS).filter(S => S.cls === p.cls && !S.job && !S.passive && !S.awaken && !S.buff && (S.lvReq || 1) <= 10 && !S.air).map(S => S.id).slice(0, 2);
  for (const k of SETS.set_pw_cloth.pieces) inv.equip[ITEMS[k].slot] = makeItem(k);
  recalcStats(p); p.buffs = {}; gearRt.lastSk = {};
  const cast = id => { game.skillLv[id] = Math.max(1, game.skillLv[id] || 0); Object.assign(p, { cool: {}, mp: 1e5, invul: 0 }); p.act = null; p.setState('idle'); p.z = 0; return castSkill(p, id); };
  const wait = () => new Promise(r => setTimeout(r, 700));
  const r = []; cast(ids[0]); await wait(); cast(ids[1]); await wait(); r.push(p.buffs.gear_pw_rotate && p.buffs.gear_pw_rotate.n);
  cast(ids[1]); await wait(); r.push(!!p.buffs.gear_pw_rotate);
  for (const s of SLOTS) delete inv.equip[s]; recalcStats(p);
  return { ids, r };
});
ok(RC.r[0] === 2 && RC.r[1] === false, `真放技能：${RC.ids.join(' → ')} 叠 2 层，再放一次 ${RC.ids[1]} 清零`, JSON.stringify(RC.r));

const errs = logs.filter(l => l.type === 'pageerror' || (l.type === 'error' && /TypeError|ReferenceError|frameErr/.test(l.text)));
ok(!errs.length, '没有页面错误', errs.slice(0, 3).map(l => l.text.slice(0, 200)).join(' | '));
await browser.close();
console.log(fail ? `gear70: ${fail} 项失败` : 'gear70: 全部通过');
process.exit(fail ? 1 : 0);
