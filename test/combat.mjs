// 战斗机制测试：暂停游戏循环、手动逐帧推进，逐条验证伤害公式 / 属性 / Miss / 破招 / 背击 / 浮空衰减与重力 / 倒地追击与强制起身 /
// 霸体与抓取 / 格挡 / 技能取消规则 / 蓄力 / 攻速 / 指令输入 / 受身 / 僵直度与硬直 / 决斗场保护。node test/combat.mjs
import { launch, URL_BASE } from './lib.mjs';
let fail = 0;
const report = (name, ok, info) => { if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${JSON.stringify(info)}`); };
async function open(q) {
  const { browser, page, logs } = await launch({ width: 960, height: 540 });
  await page.goto(`${URL_BASE}?${q}&mute`); await page.waitForFunction(() => window.__READY, null, { timeout: 30000 });
  await page.evaluate(() => {
    game.paused = true;
    window.T = {
      run(n) { for (let i = 0; i < n; i++) { input.frame(game.t); step(1 / 60); } },
      mob(kind = 'goblin', x = 400, y = 100, o = {}) { const m = spawnMonster(kind, x, y, o); m.control = null; m.invul = 0; m.z = 0; m.vz = 0; m.setState('idle'); Object.assign(m, o.set || {}); return m; },
      clear() { for (const e of ents) if (e !== game.player) e.remove = true; T.run(1); projs.length = 0; },
      reset(p = game.player) { Object.assign(p, { x: 300, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, superArmor: 0, hitstop: 0, dead: false, cool: {}, buffs: {} }); p.hp = p.hpMax; p.mp = p.mpMax; p.setState('idle'); resetCmb(p); },
      key(a, hold) { input.virt[a] = hold ? 1 : 2; }, release(a) { delete input.virt[a]; },
    };
  });
  return { browser, page, logs };
}
// ---------------- PvE / 通用机制（剑士测试房间） ----------------
{
  const { browser, page, logs } = await open('test&cls=sword&mobs=0');
  const R = await page.evaluate(() => {
    const out = {}, p = game.player; T.clear(); T.reset();
    for (const id of classSkills('sword', 'blade').concat(classSkills('sword', 'berserker'))) game.skillLv[id] = 5;
    game.job = 'blade'; game.skillBar = ['upslash', 'ghost', 'iai', 'rip', 'guard', 'awaken', 'wave', 'slam', 'triple', 'cross', null, null];
    const avg = (f, n = 60) => { let s = 0; for (let i = 0; i < n; i++) s += f(); return s / n; };
    // 1) 伤害类型：物理读 atk/def，魔法读 matk/mdef；属性强化 / 抗性
    Object.assign(p, { atk: 1000, matk: 2000, crit: 0, mcrit: 0, dmgUp: 0, elem: { fire: 110 }, res: null });
    const m = T.mob('goblin', 900, 100); Object.assign(m, { def: 0, mdef: 1200, hp: 1e9, hpMax: 1e9, evade: 0 });
    const hit = h => { const hp = m.hp; m.setState('idle'); m.act = null; applyHit(p, m, { dmg: 1, sure: true, ...h }, { proj: true }); return hp - m.hp; };
    out.skillPve = SKILL_PVE; out.pveAspd = PVE_ASPD;   // 刷图的技能伤害补偿、普攻基准攻速
    out.phys = Math.round(avg(() => hit({ type: 'phys' })));
    out.mag = Math.round(avg(() => hit({ type: 'mag' })));
    out.fire = Math.round(avg(() => hit({ type: 'phys', elem: 'fire' })));
    // 2) 破招：目标出招中（攻击判定还没结束）伤害 ×1.25
    out.counter = Math.round(avg(() => { m.doAct({ name: 'club', dur: 1, hits: [{ t0: 0.5, t1: 0.6, box: [0, 50, 20, 0, 60], dmg: 1 }] }); m.actT = 0.1; const hp = m.hp; applyHit(p, m, { dmg: 1, sure: true, type: 'phys' }, { proj: true }); return hp - m.hp; }));
    // 3) Miss：回避 0.6、命中 0 → 约 60% Miss
    m.evade = 0.6; let miss = 0; for (let i = 0; i < 400; i++) { m.setState('idle'); if (!applyHit(p, m, { dmg: 1, type: 'phys' }, { proj: true })) miss++; } out.missRate = miss / 400; m.evade = 0;
    // 4) 暴击：暴击率 1 → ×critDmg
    p.crit = 1; out.crit = Math.round(avg(() => hit({ type: 'phys' }))); p.crit = 0;
    // 5) 背击：目标背对攻击者，暴击率 +10%
    m.face = 1; p.x = m.x - 50; let crits = 0; p.crit = 0; for (let i = 0; i < 2000; i++) { m.setState('idle'); const hp = m.hp; applyHit(p, m, { dmg: 1, sure: true, type: 'phys' }, { proj: true }); if (hp - m.hp > 1300) crits++; } out.backCritRate = crits / 2000; T.reset();
    // 6) 浮空（刷图一级 / 二级保护，engine/juggle_core.js）：保护线之前再挑不衰减、重力不变；打满二级后变沉、挑不起来
    T.clear(); const j = T.mob('goblin', 360, 100, { set: { hp: 1e9, hpMax: 1e9, def: 0 } });
    applyHit(p, j, { dmg: 0.1, launch: 500, sure: true }, { proj: true }); const v1 = j.vz, g0 = airGravity(j);
    for (let i = 0; i < 8; i++) { j.vz = -50; applyHit(p, j, { dmg: 0.1, launch: 500, sure: true }, { proj: true }); }   // 下落中再挑（上升中再挑不会减速，见 docs/COMBAT_JUGGLE.md）
    const v9 = j.vz, g9 = airGravity(j);
    for (let i = 0; i < 200 && (!j.js || j.js.lv < 2); i++) { j.vz = -50; applyHit(p, j, { dmg: 0.1, airLift: 160, sure: true }, { proj: true }); }
    j.vz = -50; applyHit(p, j, { dmg: 0.1, launch: 500, sure: true }, { proj: true });
    out.juggle = { firstLaunchVz: Math.round(v1), ninthLaunchVz: Math.round(v9), gravity1: +g0.toFixed(3), gravity9: +g9.toFixed(3), lv: j.js && j.js.lv, lv2LaunchVz: Math.round(j.vz), gravityLv2: +airGravity(j).toFixed(3), airHits: j.cmb.air };
    // 7) 落地 → 倒地；非追击攻击打不到倒地目标；追击攻击可以，4 次后强制起身（带无敌）
    for (let i = 0; i < 200 && j.st !== 'down'; i++) T.run(1); out.downState = j.st;
    out.canHitDownNormal = canHit(p, j, {}); out.canHitDownOtg = canHit(p, j, { downHit: true });
    const sts = []; for (let i = 0; i < 6; i++) { if (j.st !== 'down') { j.z = 0; j.vz = 0; j.setState('down'); j.downTime = 5; } if (canHit(p, j, { downHit: true })) applyHit(p, j, { dmg: 0.1, downHit: true, sure: true }, { proj: true }); sts.push(j.st); T.run(1); }
    out.otgSeq = sts; out.otgInvul = +j.invul.toFixed(2);
    // 8) 霸体：普通攻击只掉血不硬直；抓取可以抓住霸体；领主抓不住
    T.clear(); const sa = T.mob('goblin', 360, 100, { set: { hp: 1e9, hpMax: 1e9 } }); sa.superArmor = 5;
    applyHit(p, sa, { dmg: 0.1, stun: 0.5, sure: true }, { proj: true }); out.saHit = sa.st;
    p.x = 300; p.face = 1; p.doAct({ name: 'g', dur: 1, hits: [] }); applyHit(p, sa, { dmg: 0.1, grab: true }, {}); out.saGrab = sa.st; out.grabbed = p.grabbed === sa;
    p.endAct(); T.run(1); out.afterRelease = sa.st;
    const boss = T.mob('goblin', 360, 60, { boss: true, set: { hp: 1e9, hpMax: 1e9 } }); p.doAct({ name: 'g', dur: 1, hits: [] }); applyHit(p, boss, { dmg: 0.1, grab: true }, {}); out.bossGrab = boss.st; p.endAct();
    // 9) 僵直度 / 硬直：攻方 stagger 250 → 硬直 ×1.6（上限）；守方 hardness 250 → ×0.5（下限）
    T.clear(); const s1 = T.mob('goblin', 360, 100, { set: { hp: 1e9, hpMax: 1e9, weight: 1 } });
    applyHit(p, s1, { dmg: 0.01, stun: 0.4, sure: true }, { proj: true }); const base = s1.stun; s1.setState('idle');
    p.stagger = 250; applyHit(p, s1, { dmg: 0.01, stun: 0.4, sure: true }, { proj: true }); const up = s1.stun; p.stagger = 0; s1.setState('idle');
    s1.hardness = 250; applyHit(p, s1, { dmg: 0.01, stun: 0.4, sure: true }, { proj: true }); const dn = s1.stun;
    out.stun = { base: +base.toFixed(3), stagger250: +up.toFixed(3), hardness250: +dn.toFixed(3) };
    // 10) 取消规则（官方现版）：普攻 → 技能随时可取消；技能 → 技能只有白名单（links）里的可以，不在白名单里后摇也不能取消；觉醒不能取消
    T.clear(); T.reset(); p.doAct(p.acts.atk1); T.run(1); T.key('s0'); T.run(1); T.release('s0'); out.basicCancel = p.act && p.act.skill;
    T.reset(); p.cool = {}; castSkill(p, 'ghost'); T.run(25); T.key('s0'); T.run(1); T.release('s0'); out.skillLate = p.act && p.act.skill; T.run(40);
    const L0 = SKILLS.ghost.links; SKILLS.ghost.links = ['upslash']; T.reset(); p.cool = {}; castSkill(p, 'ghost'); T.run(2); T.key('s0'); T.run(1); T.release('s0'); out.skillLinked = p.act && p.act.skill; SKILLS.ghost.links = L0; T.run(40);
    T.reset(); castSkill(p, 'awaken'); game.timeStop = 0; for (let i = 0; i < 60; i++) { T.key('s1'); T.run(1); T.release('s1'); T.run(1); } out.awakenCancel = p.act && p.act.skill; T.run(200);
    // 11) 蓄力：按住技能键蓄力（拔刀斩：官方只有巨剑 + 武器奥义能蓄力），松开或蓄满释放；倍率随蓄力提高
    const W0 = inv.equip.weapon, A0 = game.skillLv.wm_arcana; inv.equip.weapon = { wtype: 'greatsword', slot: 'weapon' }; game.skillLv.wm_arcana = 5;
    T.reset(); p.cool = {}; T.key('s2'); T.run(2); T.run(52); const held = p.act && { name: p.act.name, t: +p.actT.toFixed(2), charging: p.act.charging, k: p.act.chargeK, mul: +p.act.dmgMul.toFixed(2) }; T.release('s2'); T.run(80);
    T.reset(); p.cool = {}; T.key('s2'); T.run(1); T.release('s2'); T.run(40); const tap = p.act && { k: p.act.chargeK, mul: +p.act.dmgMul.toFixed(2) };
    out.charge = { held, tap }; T.run(60); inv.equip.weapon = W0; game.skillLv.wm_arcana = A0;
    // 12) 攻速：aspd 1.5 → 普攻动作速度 ×1.5
    T.reset(); p.aspd = 1.5; p.doAct(p.acts.atk1); out.aspd = p.act.spd; let n = 0; while (p.act && n < 60) { T.run(1); n++; } out.atk1Frames = n; p.aspd = 1;
    // 13) 格挡：正面攻击吸收大部分伤害、不硬直
    T.reset(); castSkill(p, 'guard', false, 's4'); T.key('s4', true); T.run(5); const g = T.mob('goblin', 360, 100); g.face = -1; const hp0 = p.hp;
    applyHit(g, p, { dmg: 5, stun: 0.5, sure: true, type: 'phys' }, {}); out.guard = { st: p.st, act: p.act && p.act.name, taken: hp0 - p.hp }; T.release('s4'); T.run(30);
    T.reset(); const hp1 = p.hp; applyHit(g, p, { dmg: 5, stun: 0.5, sure: true, type: 'phys' }, {}); out.noGuardTaken = hp1 - p.hp; out.noGuardSt = p.st;
    // 14) 抓取技能：裂波斩抓住目标 → held → 结束后被击飞
    T.clear(); T.reset(); p.cool = {}; const r = T.mob('goblin', 350, 100, { set: { hp: 1e9, hpMax: 1e9 } }); r.superArmor = 5; castSkill(p, 'rip'); T.run(14); out.ripHeld = r.st; T.run(60); out.ripAfter = r.st;
    return out;
  });
  report('物理 / 魔法伤害分别读 atk-def / matk-mdef', Math.abs(R.phys - 1000 * R.skillPve) < 44 && Math.abs(R.mag - 1000 * R.skillPve) < 44, { phys: R.phys, mag: R.mag });
  report('属性强化 110 → 伤害 ×1.5', Math.abs(R.fire / R.phys - 1.5) < 0.06, { fire: R.fire });
  report('破招伤害 ×1.25', Math.abs(R.counter / R.phys - 1.25) < 0.06, { counter: R.counter });
  report('回避 0.6 → Miss 约 60%', Math.abs(R.missRate - 0.6) < 0.08, { missRate: R.missRate });
  report('暴击 ×1.5', Math.abs(R.crit / R.phys - 1.5) < 0.06, { crit: R.crit });
  report('背击暴击率 +10%', Math.abs(R.backCritRate - 0.1) < 0.03, { backCritRate: R.backCritRate });
  report('浮空保护：保护线之前再挑不衰减，二级保护后挑不起来、变沉', Math.abs(R.juggle.ninthLaunchVz - R.juggle.firstLaunchVz) <= 2 && Math.abs(R.juggle.gravity9 - R.juggle.gravity1) < 0.01 && R.juggle.lv === 2 && R.juggle.lv2LaunchVz <= 0 && R.juggle.gravityLv2 > R.juggle.gravity1 * 2, R.juggle);
  report('落地倒地；普通攻击打不到倒地目标，追击可以', R.downState === 'down' && !R.canHitDownNormal && R.canHitDownOtg, { st: R.downState });
  report('倒地追击 4 次后强制起身（带无敌）', R.otgSeq.includes('getup') && R.otgInvul > 0, { seq: R.otgSeq, invul: R.otgInvul });
  report('霸体不硬直、抓取能抓霸体、领主抓不住', R.saHit !== 'hit' && R.saGrab === 'held' && R.grabbed && R.afterRelease !== 'held' && R.bossGrab !== 'held', { saHit: R.saHit, saGrab: R.saGrab, after: R.afterRelease, boss: R.bossGrab });
  report('僵直度 / 硬直修正', R.stun.stagger250 > R.stun.base * 1.5 && R.stun.hardness250 < R.stun.base * 0.6, R.stun);
  report('普攻可被技能取消', R.basicCancel === 'upslash', { got: R.basicCancel });
  report('技能 → 技能：白名单外后摇也不能取消，links 里的可以', R.skillLate === 'ghost' && R.skillLinked === 'upslash', { late: R.skillLate, linked: R.skillLinked });
  report('觉醒不能被取消', R.awakenCancel === 'awaken', { got: R.awakenCancel });
  report('按住蓄力：蓄满倍率提高，点按不蓄', R.charge.held && R.charge.held.k > 0.9 && R.charge.held.mul > 1.4 && R.charge.tap && R.charge.tap.k < 0.2, R.charge);
  report('攻速 1.5 → 普攻动作更快', Math.abs(R.aspd - 1.5 * R.pveAspd) < 0.001 && R.atk1Frames <= 22, { spd: R.aspd, frames: R.atk1Frames });
  report('格挡吸收正面伤害且不硬直', R.guard.st === 'act' && R.guard.act === 'guard' && R.guard.taken < R.noGuardTaken * 0.6 && R.noGuardSt === 'hit', { guard: R.guard, noGuard: R.noGuardTaken });
  report('裂波斩抓取（可抓霸体），结束后击飞', R.ripHeld === 'held' && (R.ripAfter === 'air' || R.ripAfter === 'down'), { held: R.ripHeld, after: R.ripAfter });
  const errs = logs.filter(l => l.type !== 'warning'); report('无报错（PvE）', errs.length === 0, errs.slice(0, 3));
  await browser.close();
}
// ---------------- 指令输入 / 受身（真实按键） ----------------
{
  const { browser, page, logs } = await open('test&cls=sword&mobs=0');
  await page.evaluate(() => { game.paused = false; for (const id of classSkills('sword', 'blade')) game.skillLv[id] = 5; game.job = 'blade'; const p = game.player; p.mpMax = p.mp = 99999; setInterval(() => { p.mp = p.mpMax; for (const k in p.cool) p.cool[k] = 0; }, 100); });
  // 按键以游戏帧为准（不按墙钟）：按下后等游戏至少跑过一步（game.t 前进）再松开——每个键各占一步、顺序不乱。
  // 机器忙时几个 35ms 的点按会挤进同一帧，input.frame 按 左右上下 的固定顺序记方向，↓→ 会被记成 →↓（变成崩山击）
  const kb = page.keyboard, wait = ms => page.waitForTimeout(ms);
  const stepped = () => page.evaluate(() => { const t = game.t; return new Promise(r => { const f = () => game.t > t ? r() : requestAnimationFrame(f); requestAnimationFrame(f); }); });
  const tap = async k => { await kb.down(k); await stepped(); await kb.up(k); };
  const skill = () => page.evaluate(() => { const p = game.player; return p.act && (p.act.skill || p.act.name); });
  const act = () => page.waitForFunction(() => game.player.act, null, { timeout: 3000 }).then(skill, skill);
  // 下一条指令之前：角色落地、能行动，且上一条的方向键已超过 0.3 秒游戏时间（不会被拼进下一条指令）
  const ready = () => page.waitForFunction(() => { const p = game.player, H = input.dirHist; return p.z === 0 && p.free && (!H.length || game.t - H[H.length - 1].t > 0.3); }, null, { timeout: 15000 }).catch(() => {});
  const res = {};
  await wait(300); await ready();
  await tap('ArrowDown'); await tap('ArrowRight'); await tap('KeyZ'); res.df = await act(); await ready();
  await tap('ArrowRight'); await tap('ArrowDown'); await tap('KeyZ'); res.fd = await act(); await ready();
  await tap('ArrowDown'); await tap('ArrowDown'); await tap('KeyX'); res.ddX = await act(); await ready();
  await tap('KeyZ'); res.z = await act(); await ready();
  await tap('ArrowLeft'); await tap('ArrowRight'); await tap('ArrowRight'); await tap('KeyZ'); res.bff = await act(); await ready();
  await page.evaluate(() => { const p = game.player; p.face = 1; });
  await kb.down('ArrowUp'); await stepped(); await tap('KeyZ'); await kb.up('ArrowUp'); res.u = await act(); await ready();
  // 指令键 2（Space，和 Z 分开）：↓↑+Space 血之狂暴、↓↑+Z 怒气爆发（狂战士）
  await page.evaluate(() => { game.job = 'berserker'; for (const id of classSkills('sword', 'berserker')) game.skillLv[id] = 5; });
  await tap('ArrowDown'); await tap('ArrowUp'); await tap('Space'); res.duSpace = await act(); await ready();
  await tap('ArrowDown'); await tap('ArrowUp'); await tap('KeyZ'); res.duZ = await act(); await ready();
  await page.evaluate(() => { game.job = 'blade'; });
  report('指令：↓→+Z 地裂·波动剑 / →↓+Z 崩山击 / ↓↓+X 格挡 / Z 上挑 / ←→→+Z 破军升龙击 / ↑+Z 鬼斩 / ↓↑+Space 血之狂暴 / ↓↑+Z 怒气爆发', res.df === 'wave' && res.fd === 'slam' && res.ddX === 'guard' && res.z === 'upslash' && res.bff === 'rise' && res.u === 'ghost' && res.duSpace === 'frenzy' && res.duZ === 'outrage', res);
  // 连招：X×3 → 上挑（技能取消普攻）→ 跳起 X（空中追击）→ 落地后鬼斩；木桩全程浮空 / 倒地，连击数 ≥ 7
  await page.waitForFunction(() => { const p = game.player; return p.z === 0 && p.free; });
  await page.evaluate(() => { const p = game.player; p.x = 300; p.face = 1; game.combo = 0; game.maxCombo = 0; for (const e of ents) if (e.team === 'e') e.remove = true;
    const m = spawnMonster('goblin', 360, p.y); m.control = null; m.hp = m.hpMax = 1e9; m.invul = 0; window.__m = m; window.__airMax = 0; setInterval(() => { window.__airMax = Math.max(window.__airMax, __m.z); }, 16); });
  for (let i = 0; i < 3; i++) { await tap('KeyX'); await wait(330); }
  await tap('KeyA'); await page.waitForFunction(() => game.player.act && game.player.act.skill === 'upslash'); await page.waitForFunction(() => game.player.free);
  await page.keyboard.down('ArrowRight'); await wait(60); await tap('KeyC'); await wait(400); await tap('KeyX'); await page.keyboard.up('ArrowRight'); await page.waitForFunction(() => game.player.z === 0 && game.player.st !== 'jump'); await tap('KeyS'); await wait(700);
  const combo = await page.evaluate(() => ({ maxCombo: game.maxCombo, airMax: Math.round(window.__airMax), juggle: __m.cmb.air, st: __m.st }));
  report('连招：普攻×3 → 上挑取消 → 空中追击', combo.maxCombo >= 5 && combo.airMax > 80 && combo.juggle >= 2, combo);
  // 受身：被打倒后按 C
  await page.evaluate(() => { const p = game.player; p.reboundCd = 0; p.setState('down'); p.stT = 0.2; p.downTime = 3; });
  await tap('KeyC'); await wait(50);
  const tech = await page.evaluate(() => { const p = game.player; return { st: p.st, tech: p.tech, invul: +p.invul.toFixed(2) }; });
  report('倒地按 C 受身蹲伏（蹲伏 + 无敌）', tech.st === 'getup' && tech.tech && tech.invul > 0.3, tech);
  // 后跳 ↓+C（带无敌窗口）
  await wait(900); await kb.down('ArrowDown'); await tap('KeyC'); await kb.up('ArrowDown'); await wait(40);
  const bs = await page.evaluate(() => { const p = game.player; return { act: p.act && p.act.name, invul: p.invul > 0 }; });
  report('↓+C 后跳（起跳无敌）', bs.act === 'back' && bs.invul, bs);
  const errs = logs.filter(l => l.type !== 'warning'); report('无报错（按键）', errs.length === 0, errs.slice(0, 3));
  await browser.close();
}
// ---------------- 决斗场保护机制 ----------------
{
  const { browser, page, logs } = await open('duel=sword&vs=gun&auto');
  const R = await page.evaluate(() => {
    const out = {}, A = duel.a, B = duel.b; duel.state = 'fight'; A.control = B.control = null;
    B.x = A.x + 60; B.y = A.y; B.hp = B.hpMax; resetCmb(B); A.face = 1; A.crit = A.mcrit = B.crit = B.mcrit = 0;
    out.pvp = game.pvp && isPvp(A, B);
    // 伤害修正：同一攻击在决斗场里 × PVP.dmg
    const hp0 = B.hp; B.setState('idle'); applyHit(A, B, { dmg: 1, sure: true, type: 'phys' }, { proj: true }); const d1 = hp0 - B.hp;
    const pv = game.pvp; game.pvp = false; A.fighter = false; const hp1 = B.hp; B.setState('idle'); applyHit(A, B, { dmg: 1, sure: true, type: 'phys' }, { proj: true }); const d2 = hp1 - B.hp; A.fighter = true; game.pvp = pv;
    out.pvpRatio = +(d1 / d2).toFixed(2);
    // 浮空保护：浮空中累计伤害超过 20% → 加速下落、挑空力下降
    B.hp = B.hpMax; resetCmb(B); B.setState('idle'); applyHit(A, B, { dmg: 0.1, launch: 500, sure: true }, { proj: true }); const g1 = airGravity(B);
    let k = 0; while (B.cmb.airDmg < B.hpMax * 0.26 && k++ < 200) applyHit(A, B, { dmg: 1.5, airLift: 200, sure: true }, { proj: true });
    out.air = { lv: airProtLv(B), g1: +g1.toFixed(2), g2: +airGravity(B).toFixed(2) };
    // 倒地保护：倒地后累计伤害超过 20% → 强制起身 + 0.7 秒无敌
    B.hp = B.hpMax; resetCmb(B); B.vz = 0; B.z = 0; B.setState('down'); B.downTime = 9; let st = [];
    for (let i = 0; i < 60 && B.st !== 'getup'; i++) { if (B.st === 'air') { B.z = 0; B.vz = 0; B.setState('down'); B.downTime = 9; } applyHit(A, B, { dmg: 1.5, downHit: true, sure: true }, { proj: true }); st.push(B.st); }
    out.down = { st: B.st, invul: +B.invul.toFixed(2), shown: +(B.cmb.downDmg / B.hpMax).toFixed(2) };   // 扫地保护按血条百分比
    // 抓取保护：被抓释放后 1.5 秒内不能再被抓
    B.invul = 0; B.setState('idle'); resetCmb(B); A.doAct({ name: 'g', dur: 1, hits: [] }); applyHit(A, B, { dmg: 0.1, grab: true }, {}); const held = B.st; A.endAct(); T.run(2);
    A.doAct({ name: 'g', dur: 1, hits: [] }); applyHit(A, B, { dmg: 0.1, grab: true }, {}); out.grab = { first: held, second: B.st, prot: +B.grabProt.toFixed(2) }; A.endAct();
    // 平推保护：站着连续挨打累计超过 22% → 强制击倒
    B.hp = B.hpMax; resetCmb(B); B.invul = 0; B.grabProt = 0; B.z = 0; B.vz = 0; B.setState('idle'); let st2 = [];
    for (let i = 0; i < 140 && B.st !== 'air'; i++) { B.setState('idle'); applyHit(A, B, { dmg: 0.8, stun: 0.3, sure: true, type: 'phys' }, { proj: true }); st2.push(B.st); }
    out.stand = { st: B.st, shown: +((B.hpMax - B.hp) / B.hpMax).toFixed(2) };
    // 被格斗者打中不再给 0.2 秒保护无敌（否则连不上招）
    A.invul = 0; A.setState('idle'); applyHit(B, A, { dmg: 0.1, sure: true }, { proj: true }); out.noMercyInvul = A.invul <= 0;
    return out;
  });
  report('决斗场判定 + 伤害修正', R.pvp && Math.abs(R.pvpRatio - 0.45) < 0.05, { pvp: R.pvp, ratio: R.pvpRatio });
  report('浮空保护（20% 后加速下落）', R.air.lv >= 2 && R.air.g2 > R.air.g1 * 1.5, R.air);
  report('倒地保护（扫地再掉 15% 后强制起身 + 无敌）', R.down.st === 'getup' && R.down.invul >= 0.6 && R.down.shown >= 0.15 && R.down.shown < 0.26, R.down);
  report('抓取保护', R.grab.first === 'held' && R.grab.second !== 'held' && R.grab.prot > 1, R.grab);
  report('平推保护（站立挨打 20% 后强制击倒）', R.stand.st === 'air' && R.stand.shown >= 0.2 && R.stand.shown < 0.3, R.stand);
  report('决斗场里挨打不给怜悯无敌', R.noMercyInvul, {});
  const errs = logs.filter(l => l.type !== 'warning'); report('无报错（决斗场）', errs.length === 0, errs.slice(0, 3));
  await browser.close();
}
// ---------------- 格斗家组引擎钩子（B0-E，docs/CLASS_PLAN_FIGHTER.md §4.1 第 5 条）：抓取扩展 / 投掷 / 强制硬直 / 指令 / 蹲伏 ----------------
{
  const { browser, page, logs } = await open('test&cls=fighter&fighter=1&mobs=0');
  const R = await page.evaluate(() => {
    const out = {}, p = game.player; T.clear(); T.reset();
    const big = { hp: 1e9, hpMax: 1e9 };
    const mobs = (xs, o = {}) => xs.map(x => T.mob('goblin', x, 100, { ...o, set: { ...big, ...(o.set || {}) } }));
    // 抓取动作：hits 里一个抓取判定（前方 0~140），跑到判定结束
    const grabAct = (h, dur = 1) => { p.doAct({ name: 'g', dur, hits: [{ t0: 0, t1: 0.2, box: [0, 140, 40, 0, 120], dmg: 0.01, grab: true, ...h }] }); T.run(8); };
    const heldN = L => L.filter(m => m.st === 'held' && m.heldBy === p).length;
    // 1) 老行为不变：不写新字段只抓 1 个；抓不了倒地的
    let L = mobs([340, 360, 380]); grabAct({}); out.single = { held: heldN(L), list: grabsOf(p).length }; p.endAct(); T.run(2); T.clear(); T.reset();
    L = mobs([350]); L[0].z = 0; L[0].setState('down'); L[0].downTime = 9; grabAct({}); out.downOld = L[0].st; p.endAct(); T.clear(); T.reset();
    // 2) 多目标 grabMax：前方 4 只抓 3 只；grabsOf 顺序 = 主目标 + 其余；放手全放
    L = mobs([330, 350, 370, 390]); grabAct({ grabMax: 3 }); out.multi = { held: heldN(L), list: grabsOf(p).length, primary: grabsOf(p)[0] === p.grabbed };
    p.endAct(); T.run(2); out.multiRelease = heldN(L); T.clear(); T.reset();
    // 3) grabRange：判定只碰到 1 只，身后 / 远处 200 以内的一起卷过来，更远的不管
    L = mobs([360, 150, 480, 700]); grabAct({ grabRange: 210 }); out.range = { held: heldN(L), far: L[3].st }; p.endAct(); T.run(2); T.clear(); T.reset();
    // 4) grabDown：能抓倒地的
    L = mobs([350]); L[0].z = 0; L[0].setState('down'); L[0].downTime = 9; grabAct({ grabDown: true }); out.down = L[0].st; p.endAct(); T.clear(); T.reset();
    // 5) grabAir：'only' 只抓空中的；false 不抓空中的
    L = mobs([350]); grabAct({ grabAir: 'only' }); out.airOnlyGround = L[0].st; p.endAct(); T.run(2); T.clear(); T.reset();
    L = mobs([350]); L[0].z = 40; L[0].setState('air'); grabAct({ grabAir: 'only' }); out.airOnlyAir = L[0].st; p.endAct(); T.run(2); T.clear(); T.reset();
    L = mobs([350]); L[0].z = 40; L[0].setState('air'); grabAct({ grabAir: false }); out.airFalse = L[0].st === 'held'; p.endAct(); T.run(2); T.clear(); T.reset();
    // 6) grabInvul：抓住期间施放者无敌，放开后恢复
    L = mobs([350]); grabAct({ grabInvul: true }); out.invulHeld = p.invul > 0; p.endAct(); T.run(6); out.invulAfter = +p.invul.toFixed(3); T.clear(); T.reset();
    L = mobs([350]); grabAct({}); out.invulPlain = p.invul > 0; p.endAct(); T.clear(); T.reset();
    // 7) onGrabFail：领主抓不住 → 回调（抓轰炮：强制硬直）
    const boss = T.mob('goblin', 350, 100, { boss: true, set: big }); boss.superArmor = 5; let failed = null, stun0 = 0;
    grabAct({ onGrabFail: (a, t) => { failed = t; addStatus(t, 'hold', 2, { src: a }); stun0 = t.stun; } }); out.fail = { called: failed === boss, st: boss.st, stun: +stun0.toFixed(2) }; p.endAct(); T.clear(); T.reset();
    // 8) throwAll：多目标全部扔出
    L = mobs([330, 350, 370]); grabAct({ grabMax: 3 }, 2); const thrown = throwAll(p, { dmg: 0.01, launch: 300 }); out.throwAll = { n: thrown.length, held: heldN(L), left: grabsOf(p).length, st: L.map(m => m.st) }; p.endAct(); T.run(60); T.clear(); T.reset();
    // 9) throwArc：抓住后往前扔 200，路上撞到另一只，落地砸倒
    L = mobs([340, 505]); grabAct({}, 2); const x0 = L[0].x, hp1 = L[1].hp;
    throwArc(p, L[0], { dx: 200, h: 80, dur: 0.4 }); out.arcStart = { thrown: !!L[0].thrown, held: L[0].heldBy === p, grabbed: p.grabbed === L[0] };
    let zMax = 0; for (let i = 0; i < 24; i++) { T.run(1); zMax = Math.max(zMax, L[0].z); }
    for (let i = 0; i < 90 && L[0].st === 'air'; i++) T.run(1);
    out.arc = { dx: Math.round(L[0].x - x0), zMax: Math.round(zMax), st: L[0].st, otherHit: L[1].hp < hp1, otherSt: L[1].st };
    p.endAct(); T.run(60); T.clear(); T.reset();
    // 10) 强制硬直 hold：霸体照样打断；领主 ×0.3；原来的 stun 对霸体仍然不打断（老行为）
    const sa = T.mob('goblin', 400, 100, { set: big }); sa.superArmor = 5; sa.doAct({ name: 'club', dur: 2, superArmor: true, hits: [] });
    addStatus(sa, 'hold', 1, { src: p }); out.hold = { st: sa.st, stun: +sa.stun.toFixed(2), act: !!sa.act }; T.run(30); out.holdMid = sa.st; T.run(40); out.holdEnd = sa.st;
    const bs = T.mob('goblin', 500, 100, { boss: true, set: big }); addStatus(bs, 'hold', 1, { src: p }); out.holdBoss = +bs.status.hold.t.toFixed(2);
    const sa2 = T.mob('goblin', 600, 100, { set: big }); sa2.superArmor = 5; sa2.doAct({ name: 'club', dur: 2, superArmor: true, hits: [] }); addStatus(sa2, 'stun', 1, { src: p }); out.stunSA = { st: sa2.st, t: +sa2.status.stun.t.toFixed(2) };
    T.clear(); T.reset();
    // 11) 指令：按住↑ + Z（holdu）和 ↑ + Z 分得开；空中 C（['', id, 'jump'] + air + airOnly）；地面 C 照常起跳
    const mk = (id, o) => defSkill(id, { name: id, cls: 'fighter', lvReq: 1, mp: 0, cd: 0.1, act: () => ({ name: id, dur: 0.3, hits: [] }), ...o });
    mk('_t_up', {}); mk('_t_holdu', {}); mk('_t_air', { air: true, airOnly: true });
    const C = CLASSES.fighter, cmd0 = C.cmds; C.cmds = [['u', '_t_up'], ['holdu', '_t_holdu'], ['', '_t_air', 'jump']]; C.cmdsSorted = null;
    for (const id of ['_t_up', '_t_holdu', '_t_air']) game.skillLv[id] = 1;
    const cast = () => p.act && p.act.skill;
    T.key('up'); T.run(1); T.key('cmd'); T.run(1); out.cmdU = cast(); T.release('up'); T.release('cmd'); T.run(30); T.reset();
    T.key('up'); T.run(16); T.key('cmd'); T.run(1); out.cmdHoldU = cast(); T.release('up'); T.release('cmd'); T.run(30); T.reset();
    T.key('jump'); T.run(1); T.release('jump'); out.groundC = p.jumpPrep > 0 && p.st === 'idle' ? 'prep' : p.st; T.run(5); out.groundC += p.z; T.run(1); out.groundC += p.st; T.run(4); T.key('jump'); T.run(1); T.release('jump'); out.airC = cast(); T.run(80); T.reset();
    // 12) 跑攻中 X：跑攻动作的 keyLinks { attack: 'f_chain' }（B3 的疾风追击）：学了才派生，没学照常
    // 派生窗口从肩撞 0.16 秒起（先让肩撞打到人）；测试房间默认学了所有技能，先把 f_chain 设成没学；用完换回真的疾风追击
    const realChain = SKILLS.f_chain, lv0 = game.skillLv.f_chain; mk('f_chain', { act: () => ({ name: 'f_chainT', dur: 0.3, basic: true, hits: [] }) });
    game.skillLv.f_chain = 0; p.doAct(p.acts.dash); T.run(24); T.key('attack'); T.run(1); T.release('attack'); out.dashXNo = p.act && p.act.name; T.run(40); T.reset();
    game.skillLv.f_chain = 1; p.doAct(p.acts.dash); T.run(24); T.key('attack'); T.run(1); T.release('attack'); out.dashX = cast(); T.run(40); T.reset();
    if (realChain) SKILLS.f_chain = realChain; else delete SKILLS.f_chain; if (lv0 === undefined) delete game.skillLv.f_chain; else game.skillLv.f_chain = lv0; for (const id of ['_t_up', '_t_holdu', '_t_air']) { delete SKILLS[id]; delete game.skillLv[id]; } C.cmds = cmd0; C.cmdsSorted = null;
    // 13) 蹲伏：受击盒压低（高位攻击打不到、下段打得到）；C 起身；X 派生
    const m = T.mob('goblin', 360, 100, { set: big }); m.face = -1;
    p.doAct(fCrouchAct({ onX: e => e.doAct(e.acts.dash) })); T.run(2);
    const hi = { box: [0, 80, 30, 40, 100] }, lo = { box: [0, 80, 30, 0, 30] };
    out.crouch = { hurtH: p.hurtH(), high: overlaps(atkBox(m, hi), p), low: overlaps(atkBox(m, lo), p) };
    T.key('jump'); T.run(2); T.release('jump'); out.crouchC = { act: p.act && p.act.name, st: p.st, hurtH: p.hurtH() }; T.run(10); T.reset();
    p.doAct(fCrouchAct({ onX: e => e.doAct(e.acts.dash) })); T.run(2); T.key('attack'); T.run(1); T.release('attack'); out.crouchX = p.act && p.act.name;
    return out;
  });
  report('抓取老行为不变：默认只抓 1 个、抓不了倒地的', R.single.held === 1 && R.single.list === 1 && R.downOld !== 'held', { single: R.single, down: R.downOld });
  report('多目标抓取 grabMax：前方 4 只抓 3 只，放手全放', R.multi.held === 3 && R.multi.list === 3 && R.multi.primary && R.multiRelease === 0, { multi: R.multi, release: R.multiRelease });
  report('范围抓取 grabRange：周围的一起卷过来，远的不抓', R.range.held === 3 && R.range.far !== 'held', R.range);
  report('grabDown 抓倒地 / grabAir 空中投', R.down === 'held' && R.airOnlyGround !== 'held' && R.airOnlyAir === 'held' && !R.airFalse, { down: R.down, g: R.airOnlyGround, a: R.airOnlyAir, airFalse: R.airFalse });
  report('grabInvul：抓住期间无敌，放开后恢复；不写不无敌', R.invulHeld && R.invulAfter <= 0 && !R.invulPlain, { held: R.invulHeld, after: R.invulAfter, plain: R.invulPlain });
  report('onGrabFail：领主抓不住 → 回调（强制硬直打断霸体，领主 ×0.3）', R.fail.called && R.fail.st === 'hit' && Math.abs(R.fail.stun - 0.6) < 0.05, R.fail);
  report('throwAll：多目标全部扔出', R.throwAll.n === 3 && R.throwAll.held === 0 && R.throwAll.left === 0, R.throwAll);
  report('throwArc：弧线飞 200、路上撞人、落地砸倒', R.arcStart.thrown && !R.arcStart.held && !R.arcStart.grabbed && Math.abs(R.arc.dx - 200) < 25 && R.arc.zMax > 50 && R.arc.otherHit && (R.arc.st === 'down' || R.arc.st === 'getup'), { start: R.arcStart, arc: R.arc });
  report('强制硬直 hold：霸体也打断、到时恢复；领主 ×0.3；stun 对霸体照旧不打断', R.hold.st === 'hit' && Math.abs(R.hold.stun - 1) < 0.02 && !R.hold.act && R.holdMid === 'hit' && R.holdEnd !== 'hit' && Math.abs(R.holdBoss - 0.3) < 0.02 && R.stunSA.st === 'act' && Math.abs(R.stunSA.t - 0.3) < 0.02,
    { hold: R.hold, mid: R.holdMid, end: R.holdEnd, boss: R.holdBoss, stunSA: R.stunSA });
  report('指令：↑+Z / 按住↑+Z（holdu）分开；地面 C 起跳、空中 C 放空中技能', R.cmdU === '_t_up' && R.cmdHoldU === '_t_holdu' && R.groundC === 'prep0jump' && R.airC === '_t_air', { u: R.cmdU, holdu: R.cmdHoldU, groundC: R.groundC, airC: R.airC });
  report('跑攻中 X：学了疾风追击才派生', R.dashXNo === 'dash' && R.dashX === 'f_chain', { no: R.dashXNo, yes: R.dashX });
  report('蹲伏：受击盒压低（高位打不到、下段打得到），C 起身、X 派生', R.crouch.hurtH <= 20 && !R.crouch.high && R.crouch.low && R.crouchC.act !== 'f_crouch' && R.crouchC.hurtH > 90 && R.crouchX === 'dash', { crouch: R.crouch, c: R.crouchC, x: R.crouchX });
  const errs = logs.filter(l => l.type !== 'warning'); report('无报错（格斗家钩子）', errs.length === 0, errs.slice(0, 3));
  await browser.close();
}
console.log(fail ? `${fail} 项失败` : '全部通过');
process.exit(fail ? 1 : 0);
