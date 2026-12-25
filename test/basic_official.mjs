// 普攻对照官方的单测（docs/PVP_HITSTUN.md）：原地平 A、武器僵直排序、狂战士暴走、第 3 刀打倒、里·鬼剑术各武器段数、剑影决斗改动、弹药推进器、僵直按时间衰减、武器类型校验
// 用法：node test/basic_official.mjs
import { launch, URL_BASE } from './lib.mjs';
const { browser, page, logs } = await launch({ width: 640, height: 360 });
await page.goto(`${URL_BASE}?duel=sword&vs=gun&auto&ai=3&mute&fighter=1&priest=1`);
await page.waitForFunction(() => window.__READY && game.duel, null, { timeout: 120000 });
const R = await page.evaluate(async () => {
  await loadBundles(['sword', 'gun', 'mage', 'fighter'].map(c => 'spr:' + c)); game.paused = true; window.toastMsg = () => {};
  const out = {}; let A, B;
  const start = (a, ja, o = {}) => {
    duel.start({ a, ja, b: 'sword', jb: null, wa: o.w || null, lv: DUEL_CFG.lv, ai: 3, auto: true, theme: 'ruinsDark' });
    A = duel.a; B = duel.b; A.brain = B.brain = null; A.pad = new Pad(); B.pad = new Pad(); A.hold = 0; A.keys = [];
    A.control = (e, dt) => { for (const k of A.keys.splice(0)) e.pad.tap(k); if (A.hold) e.pad.hold(A.hold > 0 ? 'right' : 'left'); e.pad.frame(game.t); playerControl(e, dt); }; B.control = e => e.pad.frame(game.t);
    for (let i = 0; i < 200 && duel.state !== 'fight'; i++) step(1 / 60); duel.guardT = 0; duel.timer = 9999;
  };
  const run = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  const place = (dx = 50) => { Object.assign(B, { hp: B.hpMax, z: 0, vz: 0, vx: 0, invul: 0, hitstop: 0, superArmor: 0, stun: 0, face: -1, pvpLockT: 0, dead: false }); B.act = null; resetCmb(B); B.cmb.landed = false; B.setState('idle'); Object.assign(A, { hitstop: 0, vx: 0, vy: 0, z: 0, face: 1, x: 500, invul: 0 }); A.act = null; A.setState('idle'); B.x = 500 + dx; A.y = B.y = DEPTH / 2; };
  const rnd0 = Math.random, hit1 = (act, over = {}) => { Math.random = () => 0.999; try { return hit2(act, over); } finally { Math.random = rnd0; } };   // 不暴击（暴击多停 0.02 秒）
  const hit2 = (act, over = {}) => { place(); A.act = { ...act }; A.setState('act'); applyHit(A, B, { ...act.hits[0], sure: true, dmg: 0.001, ...over }); const r = { st: B.st, stun: B.stun, stop: A.hitstop, stopB: B.hitstop }; A.act = null; A.setState('idle'); return r; };
  const buff = id => { A.cool = {}; A.mp = A.mpMax; castSkill(A, id); run(90); };

  // 原地平 A：每个职业都不按方向 = 不动；按住前 = 往前；按住后 = 不往前
  out.step = {};
  for (const [c, j] of [['sword', null], ['sword', 'berserker'], ['sword', 'blade'], ['sword', 'ghostblade'], ['fighter', 'striker'], ['mage', 'battlemage'], ['mage', null]]) {
    const r = []; for (const h of [0, 1]) { start(c, j); place(260); A.hold = 0; const x0 = A.x; A.hold = h; A.keys.push('attack'); run(1); const st0 = A.act && A.act.name; let a = 0; for (let i = 0; i < 30; i++) { if (A.act && /^atk/.test(A.act.name)) { const b = A.x; run(1); a += A.x - b; } else run(1); } r.push([st0, Math.round(a)]); } out.step[c + ':' + (j || '')] = r; }
  // 跑攻照样往前冲
  start('sword', null); place(300); { const x0 = A.x; A.doAct(A.acts.dash); run(20); out.dash = Math.round(A.x - x0); }

  // 武器：对方僵直 巨剑 > 钝器 > 短剑 > 太刀；自己的停顿 巨剑 ≥ 钝器 ≥ 短剑 > 太刀 > 光剑
  out.w = {}; for (const w of ['katana', 'shortsword', 'club', 'greatsword', 'lightsaber']) { start('sword', 'blade', { w }); out.w[w] = { ...hit1(A.acts.atk1), wt: wtypeOf(A) }; }
  start('sword', null); out.third = [hit1(A.acts.atk3).st]; start('sword', 'berserker'); A.buffs = {}; out.third.push(hit1(A.acts.atk3).st); start('sword', null);

  // 狂战士：狂暴 + 暴走 = 僵直 ×1.5、自己停顿减半；暴走决斗 30 秒 / 冷却 40 秒
  start('sword', 'berserker'); buff('frenzy'); const f0 = hit1(A.acts.atk1); A.cool = {}; castSkill(A, 'rampage'); run(1); run(60); const f1 = hit1(A.acts.atk1);
  out.frenzy = { x: +(f1.stun / f0.stun).toFixed(2), self: +(f1.stop / f0.stop).toFixed(2), stopB: +(f1.stopB / f0.stopB).toFixed(2), n: ['atk1', 'atk2', 'atk3', 'atk4'].map(k => A.acts[k].hits.reduce((s, h) => s + (h.max || 1), 0)) };

  // 飞行道具按发出它的那一招算暴走加成，不看人物现在在做什么
  { const P = (act, src) => { place(); A.act = act; A.setState(act ? 'act' : 'idle'); applyHit(A, B, { dmg: 0.001, stun: 0.4, sure: true }, { proj: true, srcProj: { srcAct: src } }); const s = B.stun; A.act = null; A.setState('idle'); return s; }; const base = P(null, { skill: 'kazan' }); out.rampProj = { own: +(P(null, { skill: 'cross' }) / base).toFixed(2), other: +(P({ ...A.acts.atk1 }, { skill: 'kazan' }) / base).toFixed(2) }; }
  start('sword', 'berserker'); buff('frenzy'); A.cool = {}; castSkill(A, 'rampage'); run(1); const rampF = Math.round(A.cool.rampage), rampMax = skillCdMax(A, SKILLS.rampage);
  start('sword', 'berserker'); A.cool = {}; castSkill(A, 'rampage'); run(1); out.ramp = { t: A.buffs.rampage && Math.round(A.buffs.rampage.t), cd: Math.round(A.cool.rampage), f: rampF, max: rampMax };

  // 里·鬼剑术：光剑 3 刀 6 下、太刀 4 刀 8 下末刀上挑、钝器第 3 刀 3 下、巨剑 2 刀
  out.rk = {}; for (const w of ['katana', 'lightsaber', 'club', 'greatsword', 'shortsword']) { start('sword', 'blade', { w }); const L = [], o = []; let a = SKILLS.rikiken.act(1, A); while (a) { L.push(a.hits.reduce((s, h) => s + (h.max || 1), 0)); o.push(a); a = a.follow && a.follow(); } const l = o[o.length - 1].hits[0];
    let n = 0; const n0 = Math.min(2, o.length - 1); place(50); const ah = applyHit; B.superArmor = 9; A.doAct(o[n0]); const g0 = B.cmb.hits; run(30); n = B.cmb.hits - g0; out.rk[w] = { L, launch: !!l.launch, down: !!l.down, bounce: !!l.bounce, real: n, want: L[n0] }; }

  // 里鬼真按键：一直连按技能键，每一刀的几下都要打满（不重启第一刀、不丢下数）；钝器带 1.04 攻速（帧误差最容易丢第 3 下）
  out.rkKeys = {}; for (const [w, want] of [['katana', 8], ['lightsaber', 6], ['club', 6], ['greatsword', 2]]) { start('sword', 'blade', { w }); place(50); A.kit.bar[0] = 'rikiken'; B.superArmor = 99; B.control = () => {}; if (w === 'club') A.aspd = 1.04;
    const names = []; let last = null; for (let i = 0; i < 200; i++) { if (i % 4 === 0 && !(A.act && A.act.rk && !A.act.follow)) A.keys.push('s0'); run(1); B.x = A.x + 50; B.z = 0; if (A.act && A.act !== last) names.push(A.act.name); if (last && last.rk && !last.follow && !A.act) break; last = A.act; } out.rkKeys[w] = { hits: B.cmb.hits, want, names }; }
  // 钝器末刀砸站着的人：往下砸再弹，不是先往上飞
  start('sword', 'blade', { w: 'club' }); { let a = SKILLS.rikiken.act(1, A); while (a.follow) a = a.follow(); place(); A.act = { ...a }; A.setState('act'); applyHit(A, B, { ...a.hits[0], sure: true, dmg: 0.001 }); out.clubEnd = { vz: Math.round(B.vz), st: B.st }; let up = 0; for (let i = 0; i < 40; i++) { run(1); up = Math.max(up, B.vz); } out.clubEnd.up = Math.round(up); }
  // 走着松手马上平 A：站住不滑
  out.slide = {}; for (const j of [null, 'ghostblade']) { start('sword', j); place(260); A.hold = 1; run(6); A.hold = 0; A.keys.push('attack'); const x0 = A.x; run(12); out.slide[j || 'base'] = +(A.x - x0).toFixed(1); }
  // AI：平 A 不按前不会往前走，够不着时要自己按住前
  start('sword', null); place(130); A.brain = new FighterBrain(A, 3); A.control = aiFighterControl; run(1); A.act = null; A.setState('idle'); A.doAct(A.acts.atk1); A.brain.nextThink = 1e9; { const x0 = A.x; run(14); out.aiStep = +(A.x - x0).toFixed(1); } A.brain = null;

  // 剑影：决斗里第 2 刀打不到倒地的、第 1 刀可以；第 3 刀僵直比刷图版轻；官方冷却
  start('sword', 'ghostblade'); const g = k => { place(50); B.setState('down'); B.downTime = 9; return canHit(A, B, A.acts[k].hits[0]); };
  out.gb = { otg1: g('atk1'), otg2: g('atk2'), s3: +(hit1(A.acts.atk3).stun / hit1(SWORD_ACTS_GB.atk3).stun).toFixed(2), start: Object.fromEntries(['gb_step', 'gb_riko', 'gb_ghostslash', 'gb_kaiten'].map(i => [i, duelStartCdOf(i)])) };
  A.cool = {}; place(200); A.mp = A.mpMax; castSkill(A, 'gb_step'); out.gb.cd = Math.round(A.cool.gb_step); out.gb.sa = !!(A.act && A.act.superArmor);

  // 离魂一闪起手被打断：不再瞬移过去补那一斩；幻鬼步到达没有无敌
  start('sword', 'ghostblade'); A.cool = {}; place(200); A.mp = A.mpMax; castSkill(A, 'gb_riko'); run(3); { const x0 = A.x; applyHit(B, A, { dmg: 0.001, stun: 1, sure: true, knock: 0 }); run(30); out.riko = { st: A.st, dx: Math.round(Math.abs(A.x - x0)), inv: +A.invul.toFixed(2), hits: B.cmb.hits }; }
  start('sword', 'ghostblade'); A.cool = {}; place(200); A.mp = A.mpMax; castSkill(A, 'gb_riko'); run(2); { const s = gbPhantom(A); if (s) s.retraceOk = true; A.act = null; A.setState('idle'); A.invul = 0; const okc = castSkill(A, 'gb_retrace'); run(2); out.retrace = { act: A.act && A.act.name, ok: okc, inv: +A.invul.toFixed(2), cd: Math.round(A.cool.gb_retrace), max: skillCdMax(A, SKILLS.gb_retrace) }; }

  // 联机影子重放：剑影第 4 刀有自己的动作；里鬼按主机的第几刀 / 攻速；鬼步里放的剑术是鬼步形态
  { const v0 = netDuel.view; A.ghost = true; A.acts = CLASSES.sword.acts; A.self = null; netDuel.view = { a: A, b: B }; place(200);
    netDuel.onAct({ w: 0, b: 'atk4', f: 1 }); const atk4 = A.act && A.act.name; netDuel.onAct({ w: 0, s: 'gb_break', lv: 1, gs: 1, f: 1 }); const gs = A.act && A.act.name; netDuel.onAct({ w: 0, s: 'gb_break', lv: 1, f: 1 }); const plain = A.act && A.act.name;
    start('sword', 'blade', { w: 'lightsaber' }); A.ghost = true; A.self = null; netDuel.view = { a: A, b: B }; netDuel.onAct({ w: 0, s: 'rikiken', lv: 1, rk: 3, sp: 1.18, f: 1 }); out.shadow = { atk4, gs, plain, rk: A.act && A.act.name, spd: A.act && A.act.spd }; netDuel.view = v0; A.ghost = false; }

  // 弹药专家：决斗里每跳 2 次（有 02X 多 1 次）、间隔 2 秒、姿态恢复耗 3
  start('gun', 'spitfire'); run(2); out.sf = { max: nitroMax(A) - (sfLv(A, 'gs_02x') > 0 ? 1 : 0), cd: nitroCfg().cd, rec: nitroCfg().rec };
  // 推进器真按键：跳起 → 上升（剩 1 次少 1）→ 马上按急降被 2 秒间隔挡住 → 间隔过了才行；受身用掉 3 次
  { A.nitro = 8; run(1); const n0 = A.nitro; A.keys.push('jump'); run(9); A.keys.push('jump'); run(1); const up = A.act && A.act.name, n1 = A.nitro; A.keys.push('cmdB'); run(1); const blocked = A.act && A.act.name, n2 = A.nitro; A.act = null; A.z = 160; A.vz = 0; A.setState('jump'); A.nitroCd = 0; A.keys.push('cmdB'); run(1);
    out.sfKeys = { n0, up, n1, blocked, n2, dive: A.act && A.act.name, cd: +(A.nitroCd || 0).toFixed(1) }; }
  // 小魔女变大熊期间速放的细心缝补也按决斗冷却 10 秒
  start('mage', 'enchantress'); { A.cool = {}; A.mp = A.mpMax; if (!A.kit.bar.includes('en_mend')) A.kit.bar[0] = 'en_mend'; const k = 's' + A.kit.bar.indexOf('en_mend'); A.pad.tap(k); A.pad.frame(game.t); enQuickCast(A, A.pad, ['en_mend']); out.mend = +(A.cool.en_mend || 0).toFixed(1); }

  // 连击僵直按时间衰减：同样打了 20 下，刚开始挨打的不变短；挨了 3 秒的短 24%；最低 60%
  start('sword', null); const D = (hits, t) => { place(); B.cmb.hits = hits; B.pvpLockT = t; A.act = { ...A.acts.atk1 }; A.setState('act'); applyHit(A, B, { ...A.acts.atk1.hits[0], sure: true, dmg: 0.001, crit: 0 }); const s = B.stun; A.act = null; A.setState('idle'); return s; };
  const d0 = D(0, 0); out.decay = { many: +(D(20, 0) / d0).toFixed(2), t3: +(D(0, 3) / d0).toFixed(2), t7: +(D(0, 7) / d0).toFixed(2) };

  // 联机武器类型校验：转职用不了的武器换成默认的
  const only = Object.keys(WTYPES).find(k => WTYPES[k].jobs), T = WTYPES[only], other = openJobs(T.cls).find(j => !T.jobs.includes(j));
  const K = (job, wt) => { const k = duelKitSafe({ cls: T.cls, job, bar: [], wt, name: 'x' }); return k && k.wt; };
  out.wt = { only, bad: K(other, only), good: K(T.jobs[0], only), cross: duelKitSafe({ cls: 'sword', job: 'blade', bar: [], wt: only, name: 'x' }).wt, junk: duelKitSafe({ cls: 'sword', job: 'blade', bar: [], wt: '__proto__', name: 'x' }).wt };
  return out;
});
let fails = 0; const ok = (m, c, x) => { if (!c) fails++; console.log(c ? '✓' : '✗', m, c ? '' : JSON.stringify(x)); };
ok('原地平 A：不按方向不往前走（≤6px），按住前往前走', Object.values(R.step).every(([a, b]) => /^atk/.test(a[0]) && Math.abs(a[1]) <= 6 && b[1] >= 5), R.step);
ok('跑攻照常往前冲', R.dash > 60, R.dash);
const w = R.w; ok('武器僵直：巨剑 > 钝器 > 短剑 > 太刀', w.greatsword.stun > w.club.stun && w.club.stun > w.shortsword.stun && w.shortsword.stun > w.katana.stun, w);
ok('武器停顿：巨剑 > 钝器 > 短剑 > 太刀 > 光剑', w.greatsword.stop > w.club.stop && w.club.stop > w.shortsword.stop && w.shortsword.stop > w.katana.stop && w.katana.stop > w.lightsaber.stop, w);
ok('鬼剑士第 3 刀打中后对手还站着（硬直最长），没开狂暴的狂战士第 3 刀打倒', R.third[0] === 'hit' && (R.third[1] === 'air' || R.third[1] === 'down'), R.third);
ok('暴走：狂暴普攻对敌僵直 ×1.5、自己停顿 ×0.5、对方停顿不变', R.frenzy.x === 1.5 && Math.abs(R.frenzy.self - 0.5) < 0.02 && R.frenzy.stopB === 1, R.frenzy);
ok('狂暴普攻 4 刀 × 2 下', R.frenzy.n.join() === '2,2,2,2', R.frenzy.n);
ok('暴走决斗 30 秒 / 冷却 40 秒（开着狂暴也是 40，冷却圈按 40 画）', R.ramp.t === 30 && R.ramp.cd === 40 && R.ramp.f === 40 && R.ramp.max === 40, R.ramp);
ok('暴走：飞行道具按发出它的那一招算', R.rampProj.own === 1.5 && R.rampProj.other === 1, R.rampProj);
ok('里鬼连按技能键：每一刀的几下都打满', Object.values(R.rkKeys).every(r => r.hits === r.want), R.rkKeys);
ok('里鬼钝器末刀：站着的人直接被砸下去再弹起', R.clubEnd.vz < 0 && R.clubEnd.st === 'air' && R.clubEnd.up > 50, R.clubEnd);
ok('走着松手平 A：站住，滑动 ≤6px', Object.values(R.slide).every(v => Math.abs(v) <= 6), R.slide);
ok('AI 平 A 够不着时会按住前往前走', R.aiStep >= 4, R.aiStep);
ok('离魂一闪起手被打断：不瞬移、不补斩、不给无敌', R.riko.st === 'hit' && R.riko.dx < 10 && R.riko.inv === 0 && R.riko.hits <= 1, R.riko);   // 幻鬼自己那一下冲刺可能已经打中
ok('幻鬼步决斗：到达没有无敌、冷却 20 秒', R.retrace.act === 'gb_retrace' && R.retrace.inv === 0 && R.retrace.cd === 20 && R.retrace.max === 20, R.retrace);
ok('联机影子：剑影第 4 刀 / 鬼步形态 / 里鬼第几刀和攻速跟主机一致', /^atk4/.test(R.shadow.atk4) && /^gbStep/.test(R.shadow.gs) && R.shadow.plain === 'gb_break' && R.shadow.rk === 'rk3' && R.shadow.spd === 1.18, R.shadow);
ok('推进器按键：上升后 2 秒内急降放不出来，间隔过了能放', R.sfKeys.up === 'sfRise' && R.sfKeys.n1 === R.sfKeys.n0 - 1 && R.sfKeys.blocked === 'sfRise' && R.sfKeys.n2 === R.sfKeys.n1 && R.sfKeys.dive === 'sfDive' && R.sfKeys.cd >= 1.9, R.sfKeys);
ok('变大熊期间速放细心缝补：决斗冷却 10 秒', R.mend === 10, R.mend);
ok('里鬼：太刀 2+2+2+2 末刀上挑', R.rk.katana.L.join() === '2,2,2,2' && R.rk.katana.launch, R.rk.katana);
ok('里鬼：光剑 2+2+2 末刀砍倒', R.rk.lightsaber.L.join() === '2,2,2' && R.rk.lightsaber.down, R.rk.lightsaber);
ok('里鬼：钝器 1+1+3+1 末刀弹地', R.rk.club.L.join() === '1,1,3,1' && R.rk.club.bounce, R.rk.club);
ok('里鬼：巨剑 2 刀', R.rk.greatsword.L.length === 2, R.rk.greatsword);
ok('里鬼：实际打出的下数和表一致（短剑多一道剑气）', Object.entries(R.rk).every(([w, r]) => r.real === r.want + (w === 'shortsword' ? 1 : 0)), R.rk);
ok('剑影决斗：第 2 刀扫不到倒地的，第 1 刀可以；第 3 刀僵直减少', R.gb.otg1 && !R.gb.otg2 && R.gb.s3 < 0.95, R.gb);
ok('剑影官方冷却：鬼步 10（学了鬼咲 9）/ 开局 10，离魂一闪开局 15，鬼灵斩 20，回天 30；鬼步没有霸体', (R.gb.cd === 10 || R.gb.cd === 9) && R.gb.start.gb_step === 10 && R.gb.start.gb_riko === 15 && R.gb.start.gb_ghostslash === 20 && R.gb.start.gb_kaiten === 30 && !R.gb.sa, R.gb);
ok('弹药推进器决斗 2 次 / 2 秒 / 恢复耗 3', R.sf.max === 2 && R.sf.cd === 2 && R.sf.rec === 3, R.sf);
ok('连击僵直按时间衰减', R.decay.many === 1 && Math.abs(R.decay.t3 - 0.76) < 0.02 && Math.abs(R.decay.t7 - 0.6) < 0.02, R.decay);
ok('联机武器类型校验：转职专用武器别的转职拿不了、别的职业拿不了、乱写的换成默认', R.wt.good === R.wt.only && R.wt.bad !== R.wt.only && R.wt.cross !== R.wt.only && R.wt.junk !== '__proto__', R.wt);
const errs = logs.filter(l => /error/i.test(l)); if (errs.length) { fails++; console.log('页面报错', errs.slice(0, 5).join('\n')); }
await browser.close(); console.log(fails ? `✗ ${fails} 项失败` : '全部通过'); process.exit(fails ? 1 : 0);
