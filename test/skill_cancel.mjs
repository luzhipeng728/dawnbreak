// 通用技能后摇取消（game/skill_cancel.js，docs/SKILLS_OFFICIAL_common.md §5.3）：逐帧推进、不渲染
//   rules  规则单测：命中确认 + 取消点（最后判定结束 + 0.05 / 最后事件 + 0.05 / 60%，不超过 80%）、cancelAt / noCancel / noCancelInto / cancelNoHit、
//          BUFF / 同一招 / 抓取 / 长动作不行、links 白名单和职业柔化照旧、?nocancel 关掉、AI 的 canSkillCancel 不变、决斗冷却 ×1.2、投射物命中算这一招
//   ghost  强制取消的白色残影（engine/fx.js fxCancelGhost）：该出现的 5 种、不该出现的 4 种、位置 / 朝向 / 时长、画布里是纯白剪影；后跳-强化 10 级自动学会、旧存档退 50 SP
//   official  官方的强制取消规则：后跳-强化（空中技能能中断、太高不行、流心不行、落地无敌、放技能就解除、决斗场禁用），普攻不能取消的技能按转职（崩山击 / 地裂·波动剑 / 十字刃 / 嗜魂之手 / M-3 / 浮空铲）、
//          挡住的 ↓→+Z 记着等普攻收招放（不会变成单按 Z 的招），女漫游不耗次数的衔接方向，蓝拳仲裁怒击可以取消 + 决斗 24 秒，散打决斗 25 秒 + 疾风追击免次数，战法体术 → 龙牙 / 碎霸 / 闪击碎霸，柔道折颈
//   edge   边角：落地无敌遇到打击停顿 / 再按技能键、排队指令被打断 / 按住 X / 朝向 / 锁定、再次挑战清状态、MISS 不算命中、改形技能的取消记账、新旧版本来回切的 SP、残影画布、战法 / 柔道的补漏
//   jobs   每个职业（默认每职业一个转职，参数 all = 全部转职）：每个攻击技能对木桩放出 → 命中后在取消点按另一个攻击技能，真的切进去；取消点之前切不进去
// 用法：node test/skill_cancel.mjs [rules,ghost,official,edge,jobs] [all | sword:blade,gun:ranger]
import { launch, URL_BASE, openLists } from './lib.mjs';
const parts = (process.argv[2] || 'rules,ghost,official,edge,jobs').split(',');
const { browser, page, logs } = await launch({ width: 640, height: 360 });
let fails = 0;
const ok = (c, msg, x) => { if (c) console.log('✓', msg); else { fails++; console.log('✗', msg, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } };
const errs = []; page.on('pageerror', e => errs.push(String(e && e.message || e)));

function pageInit() {
  game.paused = true; window.toastMsg = () => {};
  const p = game.player, T = window.SC = {};
  T.step = n => { for (let i = 0; i < n; i++) step(1 / 60); };
  T.tap = k => { input.virt[k] = 2; };
  T.reset = () => {
    for (const k in input.virt) delete input.virt[k];
    input.buf.length = 0; input.dirHist.length = 0; input.down.clear();
    if (typeof clearAllSummons === 'function') clearAllSummons('audit');
    for (const e of ents) if (e !== p) e.remove = true;
    if (p.act) p.interrupt();
    game.timeStop = 0; game.cutin = null; game.timers.length = 0; game.pvp = false;
    T.step(1); projs.length = 0;
    Object.assign(p, { x: 300, y: 100, z: 0, vx: 0, vy: 0, vz: 0, face: 1, act: null, invul: 0, superArmor: 0, hitstop: 0, dead: false, cool: {}, buffs: {}, charges: {}, bsCd: 0, stun: 0, grabbed: null, chasers: [] });
    p.mpMax = Math.max(p.mpMax, 99999); p.hp = p.hpMax; p.mp = p.mpMax; p.setState('idle'); resetCmb(p);
    for (let i = 0; i < game.skillBar.length; i++) game.skillBar[i] = null;
    T.step(2);
    const m = spawnMonster('goblin', 350, 100); m.control = null; m.act = null; m.hp = m.hpMax = 1e9; m.invul = 0; m.evade = 0; m.face = -1; m.weight = 9; m.setState('idle'); m.noGrab = true;
    return m;
  };
  T.setup = (cls, job) => {
    game.job = job;
    try { onJobChange(p, job); } catch (e) { /* 部分转职没有这个钩子 */ }
    const all = classSkills(cls, job);
    for (const id of all) { const S = SKILLS[id]; if (S) game.skillLv[id] = S.maxLv || (S.passive ? 1 : 10); }
    if (typeof recalcStats === 'function') recalcStats(p);
    T.step(20);
    const atk = all.filter(id => { const S = SKILLS[id]; return S && S.act && !S.passive && !S.awaken && !S.instant && !S.airOnly && !S.whenHit && !S.recast && !S.buff && !(S.ai && ['buff', 'stance', 'mode'].includes(S.ai.kind)); });
    const buff = all.find(id => SKILLS[id] && SKILLS[id].buff && SKILLS[id].act);
    return { atk, buff };
  };
}

if (parts.includes('rules')) {
  await page.goto(`${URL_BASE}?test&mute&cls=sword&mobs=0`); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
  await page.evaluate(pageInit);
  const r = await page.evaluate(() => {
    const p = game.player, out = {}; const { atk, buff } = SC.setup('sword', 'blade');
    const ids = atk.filter(id => !SKILLS[id].links && !SKILLS[id].cancelAt && !SKILLS[id].noCancel);
    const X = ids[0], Y = ids[1];
    const put = (def, t, hit) => { SC.reset(); p.doAct({ name: 'sc', clip: 'idle', ...def }, { skill: X, lv: 1 }); p.actT = t; p.hitsDone.clear(); if (hit) p.hitsDone.set(1, 0.1); return canCancelInto(p, Y); };
    const H = { dur: 0.6, hits: [{ t0: 0.1, t1: 0.25 }] };
    out.melee = { at: skillCancelAt({ ...H, skill: X }, SKILLS[X]), before: put(H, 0.28, true), noHit: put(H, 0.31, false), after: put(H, 0.31, true) };
    out.ev = { at: +skillCancelAt({ dur: 1, events: [{ t: 0.4 }, { t: 9 }] }, SKILLS[X]).toFixed(3), none: +skillCancelAt({ dur: 1 }, SKILLS[X]).toFixed(3), cap: +skillCancelAt({ dur: 1, hits: [{ t0: 0, t1: 0.99 }] }, SKILLS[X]).toFixed(3) };
    out.blk = { long: skillCancelAt({ dur: 4, hits: [{ t0: 0, t1: 0.2 }] }, SKILLS[X]), grab: skillCancelAt({ dur: 0.6, hits: [{ t0: 0, t1: 0.2, grab: true }], gotGrab: true }, SKILLS[X]), grabRel: skillCancelAt({ dur: 1, hits: [{ t0: 0, t1: 0.2, grab: true }], gotGrab: true, relT: 0.5 }, SKILLS[X]), chg: [skillCancelAt({ dur: 1, charge: { at: 0.1 }, chargeDone: false, hits: [{ t0: 0.2, t1: 0.3 }] }, SKILLS[X]), skillCancelAt({ dur: 1, charge: { at: 0.1 }, chargeDone: true, hits: [{ t0: 0.2, t1: 0.3 }] }, SKILLS[X])], awk: skillCancelAt({ dur: 0.6 }, { awaken: true }) };
    out.fields = { noCancel: put({ ...H, noCancel: true }, 0.5, true), cancelAt: put({ ...H, cancelAt: 0.15 }, 0.16, true), cancelAtFalse: put({ ...H, cancelAt: false }, 0.5, true), noHitOk: put({ ...H, cancelNoHit: true }, 0.31, false) };
    put(H, 0.5, true); out.into = { buff: buff ? canCancelInto(p, buff) : 'none', same: canCancelInto(p, X), nci: (() => { SKILLS[Y].noCancelInto = true; const v = canCancelInto(p, Y); delete SKILLS[Y].noCancelInto; return v; })() };
    SKILL_CANCEL.on = false; out.off = put(H, 0.5, true); SKILL_CANCEL.on = true;
    put(H, 0.5, true); game.pvp = true; out.pvpOn = canCancelInto(p, Y); SKILL_CANCEL.pvp = false; out.pvpOff = canCancelInto(p, Y); SKILL_CANCEL.pvp = true; game.pvp = false; out.hurr = !!(SKILLS.pi_hurricane && SKILLS.pi_hurricane.pvpNoCancelInto);
    put(H, 0.5, true); out.ai = canSkillCancel(p);
    // 真放：命中后切进去，冷却正常；决斗里 ×1.2；links 白名单照旧（在通用规则之前）
    const realCancel = pvp => { const m = SC.reset(); game.pvp = pvp; p.x = m.x - 50; game.skillBar[0] = X; game.skillBar[1] = Y; SC.tap('s0'); SC.step(1); delete input.virt.s0;
      let at = null; for (let i = 0; i < 240 && p.act && p.act.skill === X; i++) { at = skillCancelAt(p.act, SKILLS[X]); if (at !== null && p.actT >= at && (p.hitsDone.size || p.act.hitAny)) break; SC.step(1); }
      const hit = !!(p.act && (p.hitsDone.size || p.act.hitAny)); const r0 = canCancelInto(p, Y); p.cool[Y] = 0; const ok = r0 && castSkill(p, Y, false, 's1');
      const S = SKILLS[Y], want = S.cd * (p.cdMul || 1) * (pvp && S.pvpCd ? S.pvpCd : 1) * (pvp ? SKILL_CANCEL.pvpCdMul : 1);
      const res = { X, Y, hit, ok: !!ok, now: p.act && p.act.skill, via: p.act && p.act.viaCancel, cd: +(p.cool[Y] || 0).toFixed(2), want: +want.toFixed(2) }; game.pvp = false; return res; };
    out.real = realCancel(false); out.pvp = realCancel(true);
    // 投射物：这一招放出的子弹打中才算这一招命中；上一招的子弹在新一招里打中不算
    SC.reset(); p.doAct({ name: 'sc', clip: 'idle', dur: 0.8 }, { skill: X, lv: 1 }); const m2 = ents.find(e => e !== p && !e.remove);
    spawnProj({ owner: p, x: m2.x, y: m2.y, z: 20, w: 30, d: 30, h: 60, life: 0.2, hit: { dmg: 0.1, stun: 0.1, sure: true } }); SC.step(2); const projOwn = !!p.act && !!p.act.hitAny;
    p.doAct({ name: 'sc2', clip: 'idle', dur: 0.8 }, { skill: Y, lv: 1 }); const old = { owner: p, x: m2.x, y: m2.y, z: 20, w: 30, d: 30, h: 60, life: 0.2, hit: { dmg: 0.1, stun: 0.1, sure: true } };
    p.doAct({ name: 'sc3', clip: 'idle', dur: 0.8 }, { skill: X, lv: 1 }); const pr = spawnProj(old); p.doAct({ name: 'sc4', clip: 'idle', dur: 0.8 }, { skill: Y, lv: 1 }); SC.step(2); const projOld = !!p.act && !!p.act.hitAny;
    out.proj = { own: projOwn, old: projOld, src: !!pr.srcAct };
    return out;
  });
  ok(r.melee.at > 0.29 && r.melee.at < 0.31 && !r.melee.before && !r.melee.noHit && r.melee.after, '近身技能：最后一个判定结束 + 0.05 秒以后、而且打中过才能取消', r.melee);
  ok(r.ev.at === 0.45 && r.ev.none === 0.6 && r.ev.cap === 0.8, '取消点默认值：最后事件 + 0.05、没有判定 / 事件取 60%、不超过动作时长 80%', r.ev);
  ok(r.blk.long === null && r.blk.grab === null && r.blk.awk === null, '3 秒以上的持续动作、抓着人的时候、觉醒不能通用取消', r.blk);
  ok(Math.abs(r.blk.grabRel - 0.62) < 1e-6 && r.blk.chg[0] === null && Math.abs(r.blk.chg[1] - 0.35) < 1e-6, '抓取松手 0.12 秒后能取消；蓄力中不能、松开以后和普通技能一样', r.blk);
  ok(!r.fields.noCancel && r.fields.cancelAt && !r.fields.cancelAtFalse && r.fields.noHitOk, '技能字段：noCancel / cancelAt: false 不能取消，cancelAt 改取消点，cancelNoHit 不用命中', r.fields);
  ok(r.into.buff === false && r.into.same === false && r.into.nci === false, '取消进去的只能是别的攻击技能（BUFF / 同一招 / noCancelInto 不行）', r.into);
  ok(r.pvpOn === true && r.pvpOff === false && r.hurr, '决斗：默认开（SKILL_CANCEL.pvp），可以整个关掉；蓝拳极速飓风拳决斗里不能被取消进去（pvpNoCancelInto，同干涸之泉的官方限制）', { on: r.pvpOn, off: r.pvpOff, hurr: r.hurr });
  ok(r.off === false && r.ai === false, '?nocancel 关掉；AI 判断忙不忙的 canSkillCancel 不变（AI 打法 / 决斗平衡不受影响）', { off: r.off, ai: r.ai });
  ok(r.real.hit && r.real.ok && r.real.now === r.real.Y && r.real.via === r.real.X && Math.abs(r.real.cd - r.real.want) < 0.02, `真放：${r.real.X} 打中后在后摇里切 ${r.real.Y}，冷却不变（${r.real.cd}s）`, r.real);
  ok(r.pvp.hit && r.pvp.ok && Math.abs(r.pvp.cd - r.pvp.want) < 0.02, `决斗：通用取消放出来的技能冷却 ×${1.2}（${r.pvp.cd}s）`, r.pvp);
  ok(r.proj.own && !r.proj.old && r.proj.src, '投射物：这一招放出的打中算这一招命中，上一招的子弹打中不算', r.proj);
}

if (parts.includes('ghost')) {
  await page.goto(`${URL_BASE}?test&mute&cls=sword&mobs=0`); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
  await page.evaluate(pageInit);
  const r = await page.evaluate(() => {
    const p = game.player, out = {}, { atk } = SC.setup('sword', 'blade'), X = atk[0], Y = atk[1];
    const G = () => fxList.filter(f => f.ghost);
    const cnt = (from, to) => { SC.reset(); fxList.length = 0; p._cgT = -9; from(); SC.step(4); const n0 = CGHOST.n; to(); return CGHOST.n - n0; };
    const atk1 = () => p.doAct(p.acts.atk1), skX = () => p.doAct({ name: 'sc', clip: 'idle', dur: 0.8 }, { skill: X, lv: 1 }), skY = () => p.doAct({ name: 'sd', clip: 'idle', dur: 0.8 }, { skill: Y, lv: 1 });
    out.yes = { basicSkill: cnt(atk1, skY), skillSkill: cnt(skX, skY), skillBasic: cnt(skX, () => p.doAct(p.acts.atk1, { viaCancel: X })), basicBack: cnt(atk1, () => doBackstep(p, backstepMode(p))),
      skillBack: cnt(skX, () => doBackstep(p, backstepMode(p))), hitEscape: cnt(() => { p.setState('hit'); p.stun = 1; }, () => escapeBackstep(p)) };
    out.no = { chain: cnt(atk1, () => p.doAct(p.acts.atk2)), follow: cnt(skX, skX), backAir: cnt(() => doBackstep(p, 'free'), skY), idle: cnt(() => {}, skY), monster: (() => { const m = SC.reset(), n0 = CGHOST.n; m.doAct({ name: 'a', clip: 'idle', dur: 0.5 }, { skill: X }); m.doAct({ name: 'b', clip: 'idle', dur: 0.5 }, { skill: Y }); return CGHOST.n - n0; })() };
    // 真按键：转身放技能，残影留在原地、朝旧方向；0.36 秒后消失
    SC.reset(); fxList.length = 0; p._cgT = -9; atk1(); SC.step(4); p.draw(document.createElement('canvas').getContext('2d')); const x0 = p.x, f0 = p.pose.__f; p.face = -p.face; skY();
    const g = G()[0], d = g.img.getContext('2d').getImageData(0, 0, g.img.width, g.img.height).data, W = g.img.width; let n = 0, bad = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 8) { n++; sum += (i / 4) % W; if (d[i] < 250 || d[i + 1] < 250 || d[i + 2] < 250) bad++; }
    let at = null; g.draw({ drawImage: (im, x) => { at = Math.round(x + CGHOST.W / 2 - sx(x0)); } }); p.x += 200; SC.step(10); const alive = G().length; SC.step(14);
    out.img = { n, bad, side: Math.sign(sum / n - W / 2), f0, at, alive, gone: G().length, behind: g.y < p.y };
    // 后跳-强化：10 级自动学会、不花 SP；旧存档花过的 50 SP 退一次
    const L0 = game.lvl; const mk = (lvl, k, o = {}) => { const d2 = save.migrate({ ...save.defaults('sword'), v: SAVE_V, spVer: SP_VER, lvl, sp: 7, skillLv: k ? { c_bsup: 1 } : {}, ...o }); return [d2.sp, d2.bsupFree]; };
    game.lvl = 9; game.skillLv.c_bsup = 0; learnCommon(); const a9 = game.skillLv.c_bsup; game.lvl = 10; learnCommon(); const a10 = game.skillLv.c_bsup; game.lvl = L0;
    out.bsup = { sp: SKILLS.c_bsup.spCost(0), a9, a10, refund: mk(20, true), none: mk(20, false), again: mk(20, true, { bsupFree: 1 }), low: mk(9, false), swap: mk(20, false, { bsupFree: 1 }) };
    return out;
  });
  ok(Object.values(r.yes).every(v => v === 1), '残影出现：普攻→技能、技能→技能、技能→普攻、普攻→后跳、技能→后跳、受击脱身后跳，各 1 个', r.yes);
  ok(Object.values(r.no).every(v => v === 0), '残影不出现：普攻连段、同一技能的追加段、后跳接空中技能、站着放技能、小怪', r.no);
  ok(r.img.n > 800 && r.img.bad === 0 && Math.abs(r.img.at) <= 1 && r.img.alive === 1 && r.img.gone === 0 && r.img.behind, '残影是纯白剪影，停在原地、画在角色后面，0.36 秒内消失', r.img);
  ok(r.bsup.sp === 0 && !r.bsup.a9 && r.bsup.a10 === 1 && r.bsup.refund[0] === 57 && r.bsup.none[0] === 7 && r.bsup.again[0] === 7 && r.bsup.low[0] === 7 && !r.bsup.low[1] && r.bsup.swap[0] === -43, '后跳-强化：10 级自动学会、不花 SP；旧存档花过的 50 SP 只退一次，拿到旧版页面里洗点换走的 50 SP 会扣回来', r.bsup);
}

if (parts.includes('official')) {
  const open = async cls => { await page.goto(`${URL_BASE}?test&mute&cls=${cls}&mobs=0`); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 }); await page.evaluate(pageInit);
    await page.evaluate(() => {
      const p = game.player;
      // 让角色正在放某个技能 / 普攻（时间点 t），看能不能接 id
      SC.can = (from, id, t = 0.2, o = {}) => { SC.reset(); Object.assign(game, { pvp: !!o.pvp }); const a = from === 'basic' ? p.acts.atk1 : { name: from, clip: 'idle', dur: 0.8, hits: o.hits, ...(o.act || {}) };
        p.doAct(a, from === 'basic' ? {} : { skill: from, lv: 1 }); p.actT = t; p.hitsDone.clear(); if (o.hit) p.hitsDone.set(1, 0.1); p.z = o.z || 0; if (o.pre) o.pre(p); const r = o.fn ? o.fn(p) : canCancelInto(p, id); game.pvp = false; return r; };
    }); };
  await open('sword');
  const s = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('sword', 'blade'); const bm = (o = {}) => SC.can('triple', null, o.t ?? 0.2, { ...o, fn: backstepMode });
    out.bs = { ground: bm(), air: bm({ z: 80, act: { airOnly: true } }), high: bm({ z: 140 }), pvp: bm({ pvp: true }), flow: bm({ act: { noBackstep: true } }), flowAct: flowStance().noBackstep === true && SKILLS.flow_leap.act(1, p).noBackstep === true, basic: SC.can('basic', null, 0.1, { fn: backstepMode }), basicPvp: SC.can('basic', null, 0.1, { pvp: true, fn: backstepMode }) };
    // 真按键：空中技能里 ↓+C，落地后 1 秒无敌；放技能就解除
    const key = k => { input.buf.push({ a: k, t: input.t }); };
    SC.reset(); p.z = 60; p.doAct({ name: 'sc', clip: 'idle', dur: 2, airOnly: true }, { skill: 'slam', lv: 1 }); SC.step(5); p.z = 60; p.vz = 0; input.virt.down = 1; key('jump'); SC.step(1); out.esc = { act: p.act && p.act.name, cd: Math.round(p.bsCd) }; delete input.virt.down;
    let land = null, end = null; for (let i = 0; i < 200; i++) { SC.step(1); if (land === null && p.z <= 0.01 && !p.act) land = game.t; if (land !== null && p.invul <= 0) { end = game.t; break; } } out.esc.inv = +(end - land).toFixed(2);
    const again = other => { SC.reset(); SC.can('triple', null); doBackstep(p, 'up'); for (let i = 0; i < 90 && (p.act || p.z > 0); i++) SC.step(1); SC.step(3); if (other) p.invul = 5; const a = p.invul; p.cool = {}; castSkill(p, 'upslash', false, 's0'); return [+a.toFixed(2), +p.invul.toFixed(2), p.act && p.act.skill]; };
    out.drop = again(false); out.keep = again(true);
    // 普攻限制：未转职不限；转职后只有指定转职能取消
    const J = {}; for (const j of [null, 'blade', 'soulbender', 'berserker', 'asura', 'ghostblade']) { game.job = j; J[j || '-'] = ['slam', 'wave', 'cross', 'soulhand'].map(id => +SC.can('basic', id, 0.1)).join(''); } out.force = J;
    // 剑魂普攻里打 ↓→+Z：不会出上挑，普攻收招后放出地裂·波动剑；阿修罗马上放
    const cmd = job => { game.job = job; SC.reset(); input.clearAll && (input.dirHist.length = 0); p.doAct(p.acts.atk1); SC.step(6); const seen = []; input.dirHist.push({ a: 'down', t: input.t - 0.06 }, { a: 'right', t: input.t }); key('cmd'); let n = 0; for (let i = 0; i < 60; i++) { SC.step(1); const s2 = p.act && p.act.skill; if (s2 && !seen.includes(s2)) { seen.push(s2); if (!n) n = i + 1; } } return { seen, n }; };
    out.cmdBlade = cmd('blade'); out.cmdAsura = cmd('asura'); game.job = 'blade';
    return out;
  });
  ok(s.bs.ground === 'up' && s.bs.air === 'up' && s.bs.high === null && s.bs.flow === null && s.bs.flowAct && s.bs.basic === 'free', '后跳-强化：地面 / 空中技能都能中断，跳得太高、流心 / 流心：跃不行；普攻里是普通后跳', s.bs);
  ok(s.bs.pvp === null && s.bs.basicPvp === 'free', '决斗场：后跳-强化不能用，普攻接普通后跳照常', s.bs);
  ok(s.esc.act === 'back' && s.esc.cd === 40 && s.esc.inv > 0.9 && s.esc.inv < 1.1, '空中技能里按 ↓+C：变成后跳、冷却 40 秒，落地后无敌约 1 秒', s.esc);
  ok(s.drop[0] > 0.5 && s.drop[1] < 0.3 && s.drop[2] === 'upslash' && s.keep[1] > 4, '落地无敌：放别的技能马上解除；别的来源给的无敌不受影响', { drop: s.drop, keep: s.keep });
  ok(s.force['-'] === '1111' && s.force.blade === '0000' && s.force.soulbender === '0000' && s.force.ghostblade === '0000' && s.force.berserker === '1011' && s.force.asura === '0100', '普攻取消：崩山击 / 十字刃 / 嗜魂之手只有狂战士、地裂·波动剑只有阿修罗，未转职不限', s.force);
  ok(s.cmdBlade.seen[0] === 'wave' && s.cmdBlade.seen.length === 1 && s.cmdAsura.seen[0] === 'wave' && s.cmdAsura.n <= 5 && s.cmdBlade.n > s.cmdAsura.n + 3, '普攻里打 ↓→+Z：剑魂等普攻收招再放地裂·波动剑（不会误出上挑），阿修罗马上放', { blade: s.cmdBlade, asura: s.cmdAsura });
  await open('gun');
  const g = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('gun', 'ranger'); const zero = q => { q._sty = { n: 0, last: game.t }; }, far = { hits: [{ t0: 0, t1: 0.7 }] };
    out.free = ['g_spin>g_flash', 'g_flash>g_launch', 'g_flash>g_head', 'g_flash>g_spin', 'g_launch>g_flash', 'g_head>g_flash'].map(x => { const [a, b] = x.split('>'); return +SC.can(a, b, 0.2, { ...far, pre: zero }); }).join('');
    out.pvp = +SC.can('g_spin', 'g_flash', 0.2, { ...far, pre: zero, pvp: true });
    const J = {}; for (const j of [null, 'ranger', 'launcher', 'spitfire']) { game.job = j; J[j || '-'] = ['g_m3', 'g_slide'].map(id => +SC.can('basic', id, 0.1)).join(''); } out.force = J;
    game.job = 'ranger'; SC.reset(); p.doAct(p.acts.dash); p.actT = 0.1; out.dash = canCancelInto(p, 'g_slide'); return out;
  });
  ok(g.free === '111000' && g.pvp === 1, '女漫游不耗次数的衔接：上旋踢 → 刺踢 → 浮空弹 / 致命射击（反过来要次数），决斗场也能用', g);
  ok(g.force['-'] === '11' && g.force.ranger === '00' && g.force.spitfire === '00' && g.force.launcher === '10' && g.dash, '普攻取消：M-3 只有枪炮师、浮空铲都不行；滑铲（跑攻）里照样接浮空铲', g);
  await open('priest');
  const i = await page.evaluate(() => { const p = game.player; SC.setup('priest', 'monk'); const far = { hits: [{ t0: 0, t1: 0.7 }], pre: q => { q._piDryT = -99; } }; return { dry: skLv(p, 'pi_dry'), out: SC.can('pi_nuke', 'p_smasher', 0.2, far), awk: SC.can('pi_awaken', 'p_smasher', 0.2, far), cd: piDryCd(p), pvp: (() => { game.pvp = true; const v = piDryCd(p); game.pvp = false; return v; })() }; });
  ok(i.dry > 0 && i.out && !i.awk && i.cd === 3.5 && i.pvp === 24, '蓝拳干涸之泉：仲裁怒击能取消、觉醒不行；3.5 秒一次，决斗场 24 秒', i);
  await open('fighter');
  const f = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('fighter', 'striker'); const far = { hits: [{ t0: 0, t1: 0.7 }] }, empty = q => { q._fsm = { n: 0, last: game.t }; q._fsDuelT = -99; };
    out.per = fsShiftPer(p); game.pvp = true; out.perPvp = fsShiftPer(p); game.pvp = false;
    out.chain = +SC.can('f_chain', 'f_hammer', 0.2, { ...far, pre: empty, pvp: true }); out.other = +SC.can('fs_elbow', 'f_hammer', 0.2, { ...far, pre: empty, pvp: true }); out.pve = +SC.can('f_chain', 'f_hammer', 0.2, { ...far, pre: empty });
    const use = from => { SC.reset(); p._fsm = { n: 3, last: game.t }; p._fsDuelT = -99; game.pvp = true; p.doAct({ name: from, clip: 'idle', dur: 0.8, ...far }, { skill: from, lv: 1 }); p.actT = 0.2; if (canCancelInto(p, 'f_hammer')) castSkill(p, 'f_hammer', false, 's0'); const n = p._fsm.n; game.pvp = false; return [p.act && p.act.skill, n]; }; out.use = [use('f_chain'), use('fs_elbow')];
    SC.setup('fighter', 'grappler'); out.neck = ['fg_tackle', 'fg_pierce'].map(id => { SC.reset(); p.doAct(SKILLS[id].act(1, p), { skill: id, lv: 1 }); p.actT = 0.2; p.hitsDone.set(1, 0.1); return +canCancelInto(p, 'fg_necksnap'); }).join(''); return out;
  });
  ok(f.perPvp === 25 && f.per < 4 && f.chain === 1 && f.other === 0 && f.pve === 0 && f.use[0][0] === 'f_hammer' && f.use[0][1] === 3 && f.use[1][1] === 2, '散打柔化：决斗场 25 秒恢复 1 次；决斗场里疾风追击取消接别的技能不耗次数', f);
  ok(f.neck === '11', '柔道家：野蛮冲撞 / 彗星冲击命中后能接折颈', f.neck);
  await open('mage');
  const m = await page.evaluate(() => { SC.setup('mage', 'battlemage'); const H = { hits: [{ t0: 0.05, t1: 0.2 }] }; const L = ['mg_fang', 'bm_smash', 'bm_flashsmash']; return { late: L.map(id => +SC.can('mg_sky', id, 0.4, H)).join(''), early: L.map(id => +SC.can('mg_sky', id, 0.15, H)).join(''), other: +SC.can('mg_sky', 'bm_round', 0.4, H), pvpMiss: +SC.can('mg_sky', 'mg_fang', 0.4, { ...H, pvp: true }), pvpHit: +SC.can('mg_sky', 'mg_fang', 0.4, { ...H, pvp: true, hit: true }) }; });
  ok(m.late === '111' && m.early === '000' && m.other === 0 && m.pvpMiss === 0 && m.pvpHit === 1, '战斗法师：体术技能的后摇没打中也能接龙牙 / 碎霸 / 闪击碎霸，决斗场要打中', m);
}

if (parts.includes('edge')) {
  const open = async cls => { await page.goto(`${URL_BASE}?test&mute&cls=${cls}&mobs=0`); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 }); await page.evaluate(pageInit); };
  await open('sword');
  const s = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('sword', 'blade');
    const land = () => { SC.reset(); SC.step(1); p.doAct({ name: 'sc', clip: 'idle', dur: 0.8 }, { skill: 'triple', lv: 1 }); doBackstep(p, 'up'); for (let i = 0; i < 90 && (p.act || p.z > 0); i++) SC.step(1); SC.step(2); };
    const cast = id => { p.cool = {}; p.mp = p.mpMax; return castSkill(p, id, false, 's0'); };
    land(); p.hitstop = 0.4; SC.step(26); const a = p.invul; cast('upslash'); out.stop = [+a.toFixed(2), +p.invul.toFixed(2)];
    land(); defSkill('_rc', { name: '再按', cls: 'sword', lvReq: 1, mp: 0, cd: 0, type: 'phys', act: () => ({ name: '_rc', clip: 'idle', dur: 0.3 }), recast: { ok: () => true, act: () => ({ name: '_rc2', clip: 'idle', dur: 0.3 }) } }); game.skillLv._rc = 1; cast('_rc'); out.recast = [p.act && p.act.name, +p.invul.toFixed(2)]; delete SKILLS._rc; delete game.skillLv._rc;
    const key = k => { input.buf.push({ a: k, t: input.t }); };
    // 普攻第 4 帧打 ↓→+Z（剑魂普攻不能取消成地裂·波动剑，先记着），然后 after(i) 做点别的，看 50 帧里放出了哪些技能
    const cmd = (after, o = {}) => { const m = SC.reset(); if (o.hold) input.virt.attack = 1; p.doAct(p.acts.atk1); SC.step(4); input.dirHist.length = 0; input.dirHist.push({ a: 'down', t: input.t - 0.06 }, { a: 'right', t: input.t }); key('cmd'); for (let i = 0; i < 12 && !p._cmdQ; i++) SC.step(1); const q = !!p._cmdQ, seen = []; /* 打中时有停顿，等指令真的记下来 */ let acts = new Set(), face = 0;
      for (let i = 0; i < 70; i++) { if (after) after(i, m); SC.step(1); if (p.act) acts.add(p.act.name); if (p.act && p.act.skill && !seen.includes(p.act.skill)) { seen.push(p.act.skill); face = p.face; } } for (const k in input.virt) delete input.virt[k]; return { q, seen: seen.join(), acts: [...acts].join(), face }; };
    out.plain = cmd(); out.hit = cmd((i, m) => { if (!i) applyHit(m, p, { dmg: 0.001, stun: 0.15, knock: 0, sure: true }); }); out.hold = cmd(null, { hold: true });
    out.turn = cmd(() => { input.virt.left = 1; }); out.lock = cmd(i => { if (!i) (save.data.opts ??= {}).cmdLock = { wave: true }; }); save.data.opts.cmdLock = {};
    out.netLock = [cmdLockedFor({ pad: new Pad(), kit: { cmdLock: { wave: true } } }, 'wave'), cmdLockedFor({ pad: new Pad(), kit: {} }, 'wave')];
    // MISS：碰到了但没打中 → 不能取消
    const miss = ev => { const m = SC.reset(); m.evade = ev; p.hitRate = 0; p.x = m.x - 45; const r0 = Math.random; Math.random = () => 0.3; p.doAct({ name: 'sc', clip: 'idle', dur: 0.6, hits: [{ t0: 0.05, t1: 0.2, box: [0, 100, 40, 0, 120], dmg: 0.01 }] }, { skill: 'triple', lv: 1, type: 'phys' }); for (let i = 0; i < 30 && p.actT < 0.3; i++) SC.step(1); Math.random = r0; return [p.hitsDone.size > 0, hitOk(p, p.act), skillCancelOk(p, 'upslash')].map(Number).join(''); };
    out.miss = miss(9); out.hitOk = miss(-9);
    // 流心：跃落地自动回架势 ≠ 取消；16 个残影各用各的画布
    SC.reset(); p.doAct({ ...flowStance() }, { skill: 'flow', lv: 1 }); SC.step(3); p.doAct(SKILLS.flow_leap.act(1, p), { skill: 'flow_leap', lv: 1 }); const n0 = CGHOST.n; for (let i = 0; i < 90 && p.act && p.act.skill !== 'flow'; i++) SC.step(1); out.leap = [p.act && p.act.skill, CGHOST.n - n0];
    SC.reset(); fxList.length = 0; for (let i = 0; i < 16; i++) { p._cgT = -9; fxCancelGhost(p); } const G = fxList.filter(f => f.cg); out.pool = [G.length, new Set(G.map(f => f.img)).size];
    // 再次挑战：排队指令、无敌、后跳冷却不带进新地下城
    p._cmdQ = { id: 'wave', key: 'cmd', t: 0.4, face: 1 }; p.invul = 3; p.bsInv = 1; p.bsCd = 32; const d = new Dungeon(Object.values(DUNGEONS)[0], 0, { seed: 5 }); save.data.fatigue = 999; d.start(); game.paused = true; out.retry = [!!p._cmdQ, p.invul, p.bsCd];
    return out;
  });
  ok(s.stop[0] > 0.5 && s.stop[1] <= 0.05 && s.recast[0] === '_rc2' && s.recast[1] <= 0.05, '落地无敌：经过打击停顿再放技能、再按技能键都会解除', { stop: s.stop, recast: s.recast });
  ok(s.plain.q && s.plain.seen === 'wave' && s.hit.q && s.hit.seen === '' && s.lock.seen === '', '排队指令：正常放一次；被打断 / 中途锁定就作废', { plain: s.plain, hit: s.hit, lock: s.lock });
  ok(s.hold.seen.split(',')[0] === 'wave' && !/atk2.*wave/.test(s.hold.acts) && s.turn.seen === 'wave' && s.turn.face === 1, '排队指令：按住 X 不会被连段吃掉；收招前改按别的方向，还是按打指令时的朝向放', { hold: s.hold, turn: s.turn });
  ok(s.netLock[0] === true && !s.netLock[1], '联机决斗：对手的指令锁定看他带过来的设置', s.netLock);
  ok(s.miss === '100' && s.hitOk === '111', 'MISS 不算命中，不能后摇取消', { miss: s.miss, hit: s.hitOk });
  ok(s.leap[0] === 'flow' && s.leap[1] === 0 && s.pool[0] === 16 && s.pool[1] === 16, '残影：流心跃落地自动回架势不出；同时 16 个残影各用各的画布', { leap: s.leap, pool: s.pool });
  ok(!s.retry[0] && s.retry[1] === 0 && s.retry[2] === 0, '再次挑战：排队指令、无敌、后跳冷却都清掉', s.retry);
  await open('fighter');
  const f = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('fighter', 'striker'); const start = (id, o = {}) => { SC.reset(); p._fsm = { n: 3, last: game.t }; p._fsDuelT = -99; p.doAct({ ...(o.real ? SKILLS[id].act(1, p) : { name: id, clip: 'idle', dur: 0.8, hits: o.hits }) }, { skill: id, lv: 1 }); p.actT = o.t ?? 0.2; };
    const go = id => { if (!canCancelInto(p, id)) return false; castSkill(p, id, false, 's0'); return true; };
    // 疾风追击（真动作）取消接别的：不扣柔化次数
    start('f_chain', { real: true }); go('f_hammer'); out.chain = [p.act && p.act.skill, p._fsm.n];
    // 闪步（瞬步改形）：柔化中途放 → 扣 1 次、不进冷却
    start('fs_elbow', { hits: [{ t0: 0, t1: 0.7 }] }); go('f_flash'); out.soft = [p.act && p.act.skill, p._fsm.n, !!(p.act && p.act.fsSoft), p.cool.fs_stepp || 0];
    // 决斗后摇取消进闪步：冷却 ×1.2、记 viaCancel、不扣次数
    const cd = () => { p.cool = {}; castSkill(p, 'f_flash', false, 's0'); return p.cool.fs_stepp; }; SC.reset(); game.pvp = true; const c0 = cd(); start('fs_elbow', { hits: [{ t0: 0, t1: 0.2 }], t: 0.4 }); game.pvp = true; p.act.hitAny = true; go('f_flash'); out.gen = [+(p.cool.fs_stepp / c0).toFixed(2), !!(p.act && p.act.viaCancel), p._fsm.n]; game.pvp = false;
    // 闪步冷却中没放出来 → 之后正常放不会用那次的朝向
    start('fs_elbow', { hits: [{ t0: 0, t1: 0.7 }] }); p.cool.fs_stepp = 9; go('f_flash'); p.interrupt(); p.setState('idle'); p.cool = {}; p.face = -1; input.virt.left = 1; castSkill(p, 'f_flash', false, 's0'); out.face = [p.act && p.act.skill, p.act && p.act.dir, p.face]; delete input.virt.left;
    SC.setup('fighter', 'grappler'); const chain = id => { const m = SC.reset(); p.x = m.x - 50; p.doAct(SKILLS.fg_tackle.act(1, p), { skill: 'fg_tackle', lv: 1 }); p.actT = 0.2; p.hitsDone.set(1, 0.1); p.act.hitAny = true; p.cool = {}; castSkill(p, id, false, 's0'); return +((p.act && p.act.dmgMul) || 0).toFixed(2); }; out.seis = [chain('f_seismic'), chain('fg_necksnap')];
    return out;
  });
  ok(f.chain[0] === 'f_hammer' && f.chain[1] === 3 && f.soft[0] === 'fs_stepp' && f.soft[1] === 2 && f.soft[2] && f.soft[3] === 0, '散打：疾风追击取消不扣柔化次数；柔化接闪步扣 1 次、不进冷却', f);
  ok(f.gen[0] === 1.2 && f.gen[1] && f.gen[2] === 3 && f.face[0] === 'fs_stepp' && f.face[1] === -1 && f.face[2] === -1, '散打：决斗后摇取消进闪步冷却 ×1.2；没放出来的那次不影响之后的朝向', f);
  ok(f.seis[0] > 1.05 && f.seis[0] === f.seis[1], '柔道：野蛮冲撞命中后接金刚碎吃到连环抓取加成', f.seis);
  await open('mage');
  const m = await page.evaluate(() => {
    const p = game.player, out = {}; SC.setup('mage', 'battlemage');
    const at = (id, t, o = {}) => { SC.reset(); game.pvp = !!o.pvp; p.doAct(SKILLS[id].act(1, p), { skill: id, lv: 1 }); p.act.charging = !!o.charging; p.act.chargeDone = !o.charging; p.actT = t; if (o.hit) { p.hitsDone.set(1, 0.1); p.act.hitAny = true; } const r = +canCancelInto(p, 'mg_fang'); game.pvp = false; return r; };
    return { flash: [at('bm_flash', 1.1), at('bm_flash', 1.1, { pvp: true }), at('bm_flash', 1.2, { pvp: true, hit: true })], palm: [at('mg_palm', 0.1, { charging: true }), at('mg_palm', 0.4), at('mg_palm', 0.4, { pvp: true }), at('mg_palm', 0.4, { pvp: true, hit: true })], round: [at('bm_round', 0.3), at('bm_round', 0.7), at('bm_round', 0.7, { pvp: true }), at('bm_round', 0.7, { pvp: true, hit: true })] };
  });
  ok(m.flash.join('') === '101' && m.palm.join('') === '0101' && m.round.join('') === '0101', '战法：决斗里体术技能空挥不能接龙牙；落花掌出掌后 / 圆舞棍摔完后的后摇可以接', m);
}

if (parts.includes('jobs')) {
  const arg = process.argv[3];
  const L = arg === 'all' ? (await openLists()).jobs : arg ? arg.split(',') : ['sword:blade', 'gun:ranger', 'mage:elemental', 'fighter:striker', 'priest:crusader'];
  for (const item of L) {
    const [cls, job] = item.split(':');
    await page.goto(`${URL_BASE}?test&mute&cls=${cls}&mobs=0`); await page.waitForFunction(() => window.__READY, null, { timeout: 60000 });
    await page.evaluate(pageInit);
    const r = await page.evaluate(({ cls, job }) => {
      const p = game.player; const { atk } = SC.setup(cls, job); const rows = [];
      // 取消进去用的技能：冷却清零、地面能放、没有前置条件的第一个攻击技能
      const into = X => atk.find(id => id !== X && !SKILLS[id].req && !SKILLS[id].noCancelInto && !SKILLS[id].air);
      for (const X of atk) {
        let Y = into(X); if (!Y) continue;
        const m = SC.reset(); p.x = m.x - 45; game.skillBar[0] = X; game.skillBar[1] = Y;
        if (SKILLS[X].req && SKILLS[X].req(p) !== true) { rows.push({ X, skip: 'req' }); continue; }
        SC.tap('s0'); let started = false; for (let i = 0; i < 12; i++) { SC.step(1); if (p.act && p.act.skill === X) { started = true; break; } } delete input.virt.s0;
        if (!started) { rows.push({ X, skip: 'notCast' }); continue; }
        const a = p.act; let at = skillCancelAt(a, SKILLS[X]);
        if (at === null) { rows.push({ X, skip: 'noCancel' }); continue; }
        let early = false, reached = false;
        for (let i = 0; i < 600 && p.act === a; i++) {
          at = skillCancelAt(a, SKILLS[X]); if (at === null) break;   // 动作中途换判定的每帧现算
          if (p.actT < at - 1e-6 && (p.hitsDone.size || a.hitAny) && skillCancelOk(p, Y)) early = true;
          if (p.actT >= at && (p.hitsDone.size || a.hitAny)) { reached = true; break; }
          SC.step(1);
        }
        if (at === null) { rows.push({ X, skip: 'noCancel' }); continue; }
        if (!reached) { rows.push({ X, skip: p.act === a ? 'noHit' : 'endedNoHit', at: +at.toFixed(2) }); continue; }
        // 人在空中（跳起来的招）：换一个能在空中放的；没有就跳过
        if (!airOk(p, SKILLS[Y])) { const Y2 = atk.find(id => id !== X && !SKILLS[id].req && !SKILLS[id].noCancelInto && airOk(p, SKILLS[id])); if (!Y2) { rows.push({ X, skip: 'air' }); continue; } Y = Y2; game.skillBar[1] = Y; }
        const dbg = { z: Math.round(p.z), st: p.st, can: canCancelInto(p, Y), gen: skillCancelOk(p, Y), air: airOk(p, SKILLS[Y]), usable: skillUsable(p, Y), hitstop: +p.hitstop.toFixed(2), keyLinks: !!a.keyLinks, onInput: !!a.onInput };
        p.cool[Y] = 0; p.mp = p.mpMax; SC.tap('s1'); let ok = false; for (let i = 0; i < 20; i++) { SC.step(1); if (p.act && p.act.skill === Y) { ok = true; break; } } delete input.virt.s1;
        rows.push({ X, Y, at: +at.toFixed(2), dur: +(a.dur || 0).toFixed(2), early, ok, ...(ok ? {} : { dbg, now: p.act && (p.act.skill || p.act.name), actT: +p.actT.toFixed(2) }) });
      }
      return rows;
    }, { cls, job });
    const tried = r.filter(x => !x.skip), good = tried.filter(x => x.ok && !x.early), skip = r.filter(x => x.skip);
    const bad = tried.filter(x => !x.ok || x.early);
    ok(tried.length >= 3 && bad.length === 0, `${item}：${good.length}/${tried.length} 个打中的攻击技能在后摇里切得进别的技能、取消点之前切不进（跳过 ${skip.length}：${[...new Set(skip.map(s => s.skip))].join('/')}）`, bad.length ? bad : skip.slice(0, 8));
  }
}
ok(errs.length === 0, '页面没有报错', errs.slice(0, 3));
await browser.close();
console.log(fails ? `${fails} 项失败` : '全部通过');
process.exit(fails ? 1 : 0);
