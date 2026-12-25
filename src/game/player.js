/* =====================================================================
   11. 玩家角色（“格斗者” fighter）：移动 / 双击跑 / 跳 / 普攻连段 / 跑攻 / 跳攻 / 后跳（+ 后跳-强化）/ 受身蹲伏 / 技能与取消 / 指令 / 蓄力
   同一套逻辑由 p.pad 驱动：键盘玩家 pad = input；AI / 网络对手 pad = new Pad()（见 engine/pad.js、game/fighter_ai.js）
   技能栏与技能等级：键盘玩家读 game.skillBar / game.skillLv / game.job；其他格斗者读自己的 p.kit = { bar, lv, job }
   取消规则（官方现版，见 docs/SKILLS_OFFICIAL_common.md 第 5 节）：
     普攻（含跑攻、跳攻）→ 攻击类技能：随时（强制）；Buff 类技能（S.noForce，默认 = S.buff）不能取消普攻，个别技能只有指定转职能取消（S.forceJob）；挡住的指令记 0.4 秒，普攻收招就放
     普攻 → 后跳：随时
     技能 → 其他技能：白名单——动作 / 技能上的 links（技能 id 列表，linkFrom 秒之后生效）、职业钩子 CLASSES[cls].cancelHook（次数制柔化等）；
       另外命中后进入后摇可以接任何攻击技能（通用后摇取消，game/skill_cancel.js：cancelAt / noCancel / noCancelInto / cancelNoHit）
     普攻 / 技能 → 觉醒（一 / 二 / 三觉）：随时（awkCancelOk；觉醒本身、非技能动作、写了 noAwk 的动作除外）
     技能 → 后跳：靠「后跳-强化」（c_bsup，10 级自动学会），冷却 40 秒，空中技能也行；觉醒、写了 noBackstep 的动作不能被取消。取消成功时留白色残影（engine/entity.js cancelGhostOk）
     受击 / 倒地中 ↓+C：「后跳-强化」的脱身，冷却 30 秒（和上面共用冷却），过程无敌 + 落地后 1 秒无敌（放别的技能就解除）；决斗场里后跳-强化不能用
     动作中的派生键：act.keyLinks = { attack | cmd | jump: 技能id }（例：滑铲中按 X = 起身上旋踢）；倒地 / 起身中：CLASSES[cls].getupLinks
     技能多段追加（follow）：followWin 内再按同一个键或 Z
   技能字段钩子（字段不存在就是原来的行为）：S.req(p) → true | 失败提示；S.morph(p) → 替代技能 id；S.whenHit（受击 / 倒地时才能放，函数可自定条件）；
     S.airIf(p)（满足时可在空中放）；S.recast（召唤物在场时再按）；S.instant（无动作施放）；S.only / S.excl（基础技能的转职限制，skillAllowed）；
     act.hitCancel（本技能命中后 links 才开放）；CLASSES[cls].onHurt(p, 攻击者, h, dmg)（受击后）、cancelHook(p, act, id)（职业柔化）
   ===================================================================== */
const DEG = Math.PI / 180;
// 刀光：在动作的某个时刻生成（相对角色朝向）
const slashAt = (t, o) => ({ t, fn: e => { e._sw = [o.a0 < o.a1 ? 1 : -1, game.t]; feelSwing(e, o.heavy); fxSlash({ x: e.x, y: e.y, z: e.z, face: e.face, col: e.slashCol || '#8fd8ff', hold: e, holdK: 0.3, ...(e.fighter && e.act && e.act.basic ? { thin: true } : null), ...o }); if (!o.silent) sfx.swing(o.heavy); } });
const evAt = (t, fn) => ({ t, fn });

/* ---- 通用动作：后跳（↓+C，耗 1 MP，无冷却）。官方基础后跳靠位移躲攻击，只在起跳给一小段无敌；后跳过程算“空中”，可以接空中技能
   弧线按官方录像逐帧量的（docs/OFFICIAL_FRAMES.md §2）：不蹲，按下当帧离地，贴地往后滑——滞空 23 帧、最高 0.25 个身高、匀速退 1.14 个身高，落地马上能动 ---- */
const BACK_VX = 335, BACK_VZ = 292;
const BACKSTEP = { name: 'back', clip: 'back', dur: 0.5, move: [[0, 0.5, -BACK_VX]], noCounter: true, invul: [0, 0.12],
  onStart: e => { e.jumpRun = false; e.vy = 0; e.vz = BACK_VZ; e.z = Math.max(e.z, 0.5); e.mp = Math.max(0, e.mp - 1); sfx.jump(); e._bsEsc = !!e.act.escape; if (e._bsEsc) fxText('后跳-强化', e.x, e.y, e.z + 10, { col: '#9fe8ff', size: 11 }); },
  onLand: e => { e.vx = 0; e.endAct(); },
  // 后跳-强化：落地后 1 秒内无敌（动作可能在落地前按时长结束，所以在结束时给，还在空中就等落地再开始计时，engine/entity.js）；放别的技能时这份无敌马上解除（dropBackInvul）
  onEnd: e => { if (e._bsEsc) { e._bsEsc = false; e.bsInv = 1; e.bsFall = !e.grounded; } } };
/* ---- 后跳-强化（通用被动 c_bsup，Lv10）：技能中 ↓+C 强制后跳（冷却 40 秒，空中技能也行，跳得太高的除外）；受击 / 倒地中 ↓+C 脱身（冷却 30 秒）；两种共用冷却，不受冷却缩减影响
   决斗场不能用（官方：韩服 2022-03-17 把决斗场里能学能用当作错误修掉了），只剩普通后跳 ---- */
const BSUP_CD_SKILL = 40, BSUP_CD_HIT = 30, BSUP_MAX_Z = 100;
const bsupReady = p => !game.pvp && lvOf(p, 'c_bsup') > 0 && !(p.bsCd > 0);
// 放别的技能：解除后跳-强化给的那份落地无敌（别的来源给的更长的无敌不动）
function dropBackInvul(p) { p._bsEsc = p.bsFall = false; p.bsInv = 0; }
// 进新地下城 / 回城：上一场留下的指令、无敌、取消记录、后跳冷却都清掉
function clearCombatCarry(p) { p._cmdQ = p._soft = p._gcancel = p._fsFace = null; dropBackInvul(p); p.invul = p.hitstop = p.bsCd = p.jumpPrep = p.landT = 0; p.jumpRun = p.airPose = false; }
// 受身蹲伏（docs/COMBAT_JUGGLE.md）：冷却 地下城 5 秒 / 决斗 20 秒；按住 C 最长蹲 3 秒 / 决斗 1.5 秒（全程无敌，可以慢慢挪动）；松开起身后霸体 0.3 秒 / 决斗 0.1 秒
const TECH_CD = 5, TECH_CD_PVP = 20, TECH_HOLD_MAX = 3, TECH_HOLD_PVP = 1.5, TECH_SA = 0.3, TECH_SA_PVP = 0.1, TECH_DRIFT = 0.35;
// 跳跃（官方逐帧，docs/OFFICIAL_FRAMES.md §2）：按下先蹲 6 帧再离地，滞空 52 帧、最高 1.2 个身高，落地蹲 4 帧（不挡操作）；空中普攻不改变弧线
const JUMP_V = 590, JUMP_G = 0.907, JUMP_PREP = 0.098, JUMP_LAND = 0.065;
/* ---- 职业基础属性（随等级成长；具体职业内容见 content/classes/*） ---- */
const CLASSES = {
  sword: { name: '鬼剑士', hp0: 1800, hpPer: 150, mp0: 700, mpPer: 40, atk0: 480, atkPer: 58, str0: 7, strPer: 2.2, def0: 300, defPer: 28, crit: 0.08, speed: 165, runSpeed: 345, cmds: [] },
};
// 技能栏 / 技能等级 / 转职：键盘玩家用全局存档数据，其他格斗者用自己的 kit
const barOf = p => p.kit ? p.kit.bar : game.skillBar;
const lvOf = (p, id) => ((p.kit ? p.kit.lv : game.skillLv)[id] || 0);
const jobOf = p => p.kit ? p.kit.job : game.job;
const isHuman = p => p.pad === input;
const isManual = p => p.pad === input || !!p.netHuman;   // 有真人在操作：这台机器的键盘，或者联机决斗的对手（主机上他的按键从网络来）。要不要替他自动出手 / 自动瞄准看这个
// 当前武器类型（没装备武器返回 null）
const wtypeOf = p => p.kit ? p.kit.wtype : (typeof inv !== 'undefined' && inv.equip && inv.equip.weapon && inv.equip.weapon.wtype) || null;
const SKILL_SLOTS = 14;   // 技能栏格数：两排各 7 格（ASDFGH + Alt、QWERTY + 第 7 格）

/* ---- 玩家实体 ---- */
function makePlayer(cls = 'sword', o = {}) {
  const C = CLASSES[cls];
  const p = new Ent({ team: 'p', name: C.name, model: C.model ? C.model() : buildSwordsman(), clips: CLIPS[cls] || CLIPS.sword, x: 200, y: 100, w: 13, d: 12, h: 104, hp: 2000, mpMax: 700, mp: 700,
    atk: 520, def: 300, crit: 0.1, speed: 165, runSpeed: 345, jumpV: JUMP_V, shadowR: 19, weight: 1, cls, slashCol: C.slashCol || '#8fd8ff',
    fighter: true, dmgType: C.dmgType || 'phys', ...o });
  p.acts = C.acts; p.cool = {}; p.buffs = {}; p.reboundCd = 0; p.bsCd = 0; p.airAtk = 0; p.charges = {};
  p.pad = o.pad || input; p.control = o.control || playerControl;
  p.onHurt = (a, h) => { p.hurtT = game.t; if (C.onHurt) C.onHurt(p, a, h, p.lastDmg); };   // 受击后：记时间（“被击时”指令用）+ 职业钩子
  if (!o.kit) { recalcStats(p); p.hp = p.hpMax; p.mp = p.mpMax; }
  return p;
}
// 非键盘玩家的格斗者：冷却 / MP 恢复 / BUFF 计时（键盘玩家由 game.step 处理）
function tickFighter(p, dt) {
  for (const k in p.cool) if (p.cool[k] > 0) p.cool[k] -= dt;
  if (p.dead) return;
  p.mp = Math.min(p.mpMax, p.mp + p.mpMax * 0.02 * dt);
  for (const k in p.buffs) { p.buffs[k].t -= dt; if (p.buffs[k].t <= 0) delete p.buffs[k]; }
  if (!p.ghost) tickHot(p, dt);
  if (p.baseStats) applyBuffs(p);
}
// 装填次数制技能（S.charges = 上限，S.reload = 每颗补充秒数；例：G-14 手雷 3 颗、每 2 秒补 1 颗）；技能进化的「充能」也走这里（chargeMax / chargeReload，game/skill_evo.js）
function tickCharges(p, dt) {
  const Q = p.charges || (p.charges = {});
  for (const id in Q) { const S = SKILLS[id], q = Q[id], max = chargeMax(p, id); if (!max) { delete Q[id]; continue; } if (!S.charges && q.n < 1 && !(p.cool[id] > 0)) { q.n = 1; q.t = 0; } if (q.n >= max) { q.t = 0; continue; } q.t += dt; if (q.t >= chargeReload(p, id)) { q.t = 0; q.n++; } }
}
const chargesOf = (p, id) => { const n = chargeMax(p, id); if (!n) return null; const Q = p.charges || (p.charges = {}); return (Q[id] ??= { n, t: 0 }); };
function playerControl(p, dt) {
  if (p.dead) return;
  const I = p.pad, dx = I.dx(), dy = I.dy();
  for (const b of I.buf) b.face ??= p.face;
  tickPassives(p, dt);
  tickCharges(p, dt);
  if (p._cmdQ && ((p._cmdQ.t -= dt) <= 0 || (!p.free && p.st !== 'act'))) p._cmdQ = null;   // 普攻里打出来、等着放的指令：过期 / 被打断就作废
  const Cc = CLASSES[p.cls]; if (Cc.preControl && Cc.preControl(p, I, dt)) return;   // 职业的每帧前置处理（所有状态都调；弹药专家 单兵推进器 / 姿态恢复）；true = 这一帧不再往下走
  if (p.reboundCd > 0) p.reboundCd -= dt;
  if (p.bsCd > 0) p.bsCd -= dt;
  // 后跳-强化的脱身：受击 / 倒地中 ↓+C（优先于受身）
  if ((p.st === 'hit' || p.st === 'down') && I.buffered('jump') && I.is('down') && p.z <= 1 && bsupReady(p)) { I.consume('jump'); escapeBackstep(p); return; }
  // 受击 / 倒地中才能放的技能（替身草人、幻鬼步、心灵反击……）
  if ((p.st === 'hit' || p.st === 'down' || p.st === 'air') && tryWhenHit(p)) return;
  // 受身蹲伏：倒地后按 C；蹲伏中按住 C 延长，松开起身
  if (tryTech(p)) return;
  if (p.st === 'getup' && p.techHold) { holdTech(p, I); return; }
  // 倒地 / 起身中的派生（例：女枪 倒地时按 X = 起身上旋踢）
  if ((p.st === 'down' && p.stT > 0.1) || (p.st === 'getup' && !p.tech)) { if (tryKeyLinks(p, CLASSES[p.cls].getupLinks, I)) { p.downHits = 0; p.juggle = 0; p.invul = Math.max(p.invul, 0.15); return; } }
  if (!p.free && p.st !== 'act') return;   // 硬直 / 浮空 / 倒地 / 起身 / 被抓
  // 后跳：↓ + C（站立、普攻中随时；技能中要有后跳-强化）
  const bound = !game.pvp && hasStatus(p, 'bind');   // 束缚：走不了、跳不了、后跳不了，技能也带不动人，能转身、能出招（决斗里不算：平衡是按不算调的）
  if (bound && p.jumpPrep > 0) p.setState('idle');   // 蹲着准备起跳时被缠住：不跳了
  if (!bound && I.buffered('jump') && I.is('down') && !downJumpCmd(p, I)) { const m = backstepMode(p); if (m) { I.consume('jump'); doBackstep(p, m); return; } }
  // 觉醒取消先于动作自己的输入处理（天雷落点、连按追加这类 onInput 会吞掉按键）
  if (p.st === 'act' && p.act && (p.act.onInput || p.act.keyLinks) && tryAwk(p)) return;
  if (p.st === 'act' && p.act && (p.act.onInput || p.act.keyLinks) && tryCancelSkill(p)) return;   // 通用后摇取消同样先于动作自己的输入处理（game/skill_cancel.js）
  // 动作自己处理输入（流心的 X/C/Z、移动射击、天雷落点、连按追加……）
  if (p.st === 'act' && p.act && p.act.onInput && p.act.onInput(p, I, dt)) return;
  // 派生键 / 追加段里打了多方向指令（↓→+Z 之类）：按指令放，不当成单按 Z
  if (p.st === 'act' && p.act && (p.act.keyLinks || p.act.follow) && tryLongCmd(p)) return;
  // 动作中的派生键（例：滑铲中按 X = 起身上旋踢）
  if (p.st === 'act' && p.act && p.act.keyLinks && tryKeyLinks(p, p.act.keyLinks, I, p.actT < (p.act.linkFrom || 0))) return;
  // ---- 技能（按取消规则打断普攻 / 白名单里的技能）----
  if (trySkill(p)) return;
  // ---- 动作中：普攻连段 ----
  if (p.st === 'act' && p.act) {
    const a = p.act;
    if (a.airOnly && Cc.airControl && Cc.airControl(p, I, dt)) return;   // 空中动作（跳攻 / 空中技能）中也交给职业的空中钩子（魔道学者扫把、弹药专家急降）；自己看 p.act
    const nx = typeof a.next === 'function' ? a.next(p) : a.next;
    if (a.chain && nx && !p._cmdQ && p.actT >= a.chain[0] && (I.buffered('attack') || (a.hold !== false && a.basic && I.is('attack')))) {
      if (!a.airOnly || p.airAtk < airMaxOf(p)) { I.consume('attack'); faceInput(p, dx); if (a.airOnly) p.airAtk++; p.doAct(p.acts[nx]); return; }
    }
    // 空中攻击期间允许轻微的空中移动
    if (a.airOnly) p.vx = damp(p.vx, dx * p.speed * mspdOf(p) * 0.8, 6, dt);
    if (!skillMoveCancel(p, dx, dy)) return;
    p.endAct(); if (p.st !== 'idle') return;   // 接着按下面的“地面”处理：起跳 / 走
  }
  // ---- 空中 ----
  if (p.st === 'jump') {
    if (Cc.airControl && Cc.airControl(p, I, dt)) return;   // 职业自己的空中操作（魔道学者 扫把：空中冲刺、缓降）；返回 true = 这一帧不走默认的空中处理
    if (tryKeyLinks(p, Cc.jumpLinks, I)) return;   // 跳跃中的派生（例：女漫游 地面连按 C C = 飞燕射击）
    const sp = (p.jumpRun ? p.runSpeed : p.speed) * mspdOf(p);
    p.vx = damp(p.vx, dx * sp, 5, dt); p.vy = dy * p.speed * 0.6;
    if (dx) p.face = dx;
    if (I.buffered('attack') && p.airAtk < airMaxOf(p)) { I.consume('attack'); p.airAtk++; p.doAct(p.acts.jatk); }
    return;
  }
  // ---- 地面 ----
  if (p.jumpPrep > 0) {   // 起跳前的下蹲：这几帧只等离地（中途被打断由上面的状态判断清掉）
    p.vx = p.vy = 0; if ((p.jumpPrep -= dt) > 0) { p.landT = JUMP_PREP; return; }
    p.jumpPrep = p.landT = 0; p.vz = p.jumpV; p.z = 0.5; p.airAtk = 0; p.setState('jump'); sfx.jump(); return;
  }
  if (!bound && I.consume('jump')) { const run = p.st === 'run'; p.setState('idle'); p.jumpPrep = p.landT = JUMP_PREP; p.jumpRun = run; p.vx = p.vy = 0; return; }
  if (I.buffered('attack') && isHuman(p) && tryPickup(p)) { I.consume('attack'); return; }
  if (I.consume('attack')) {
    if (p.st === 'run') { p.doAct(p.acts.dash); return; }
    faceInput(p, dx); p.doAct(p.acts.atk1); return;
  }
  // 按住 X 一直打：一轮连击打完、被打断起身后，只要还按着就接着从第一下开始（不用松开再按）；跑动中不自动出冲刺攻击
  if (I.is('attack') && p.st !== 'run' && p.acts.atk1 && p.acts.atk1.hold !== false) { faceInput(p, dx); p.doAct(p.acts.atk1); return; }
  const running = I.runDir !== 0 && dx === I.runDir;
  if (dx && bound) p.face = dx;
  if ((dx || dy) && !bound) {
    if (dx) p.face = dx;
    const sp = (running ? p.runSpeed : p.speed) * mspdOf(p);
    p.vx = dx * sp; p.vy = dy * sp * (running ? 0.72 : 0.88);
    p.setState(running ? 'run' : 'walk');
    if (running && Math.floor(p.stT * 7) !== Math.floor((p.stT - dt) * 7)) fxDust(p.x - p.face * 8, p.y, 1, 4);
  } else { p.vx = 0; p.vy = 0; if (p.st === 'walk' || p.st === 'run') p.setState('idle'); }
}
function faceInput(p, dx) { if (dx) p.face = dx; }
// 每次跳跃的空中攻击次数上限（职业可以按武器改：CLASSES[cls].airMaxOf）
function airMaxOf(p) { const C = CLASSES[p.cls]; return (C.airMaxOf ? C.airMaxOf(p) : (C.airMax || 1)) + (p.airBonus || 0); }
// 派生键表 { attack | cmd | jump | cmdB: 技能id }：学会、能用、冷却好了就放
function tryKeyLinks(p, L, I, early) {
  if (!L) return false;
  for (const k in L) {
    const id = L[k]; if (!I.buffered(k) || !skillUsable(p, id) || (p.cool[id] || 0) > 0) continue;
    if (early) { if (k === 'cmd') return true; continue; }   // 派生窗口还没开：Z 先留着，不掉到“单按 Z”放出别的招
    I.consume(k); if (castSkill(p, id, false, k)) return true;
  }
  return false;
}
/* ---- 受身蹲伏（官方：倒地后按 C 蹲伏，蹲着时无敌；按住 C 延长（地下城最长 3 秒 / 决斗 1.5 秒），可以慢慢挪；松开才起身，起身后霸体 0.3 / 0.1 秒；冷却 5 / 20 秒；耗 1 MP）---- */
function tryTech(p) {
  const I = p.pad;
  if (p.st !== 'down' || p.dead) return false;
  if (!I.buffered('jump') || p.reboundCd > 0 || p.stT < 0.05 || p.mp < 1) return false;
  I.consume('jump');
  p.z = 0; p.vz = 0; p.vx *= 0.2; p.startGetup(true); p.techHold = true; p.getupDur = 0.3; p.reboundCd = game.pvp ? TECH_CD_PVP : TECH_CD; p.mp -= 1;
  fxText('受身蹲伏', p.x, p.y, p.z, { col: '#8fd8ff', size: 11 }); fxDust(p.x, p.y, 4, 12);
  return true;
}
function holdTech(p, I) {
  if (p._pvpAutoRecover) return;   // 决斗里自己爬起来 / 保护脱出：不是按出来的受身，不能接着蹲（不然不花冷却）
  if (I.is('jump') && p.stT < (game.pvp ? TECH_HOLD_PVP : TECH_HOLD_MAX)) {
    p.getupDur = Math.max(p.getupDur, p.stT + 0.1); p.invul = Math.max(p.invul, 0.15);
    const dx = I.dx ? I.dx() : (I.is('right') ? 1 : 0) - (I.is('left') ? 1 : 0);   // 蹲着可以慢慢挪（选起身位置）
    if (dx) { p.x += dx * CLASSES[p.cls].speed * TECH_DRIFT / 60; p.face = dx; }
    if (game.t - (p._crFx || -9) > 0.22) { p._crFx = game.t; fxAura(p, '#8fd8ff', 0.28); }   // 蹲伏无敌的提示（淡蓝光）
    return;
  }
  p.techHold = false; p.getupDur = p.stT + 0.12; p.invul = Math.max(p.invul, 0.12); p.superArmor = Math.max(p.superArmor, (game.pvp ? TECH_SA_PVP : TECH_SA) + 0.12);
}
/* ---- 后跳 ---- */
// 当前能否后跳：'free'（站立 / 普攻 / 后跳本身不行）、'up'（技能中，用后跳-强化）、null
function backstepMode(p) {
  if (p.free) return p.st !== 'jump' && p.z <= 1 ? 'free' : null;
  const a = p.act; if (p.st !== 'act' || !a || a.name === 'back' || a.noBackstep) return null;
  if (a.basic || a.backOk) return p.z <= 1 && !a.airOnly ? 'free' : null;
  if (a.skill) { const S = SKILLS[a.skill]; if (S && S.awaken) return null; return p.z <= BSUP_MAX_Z && bsupReady(p) && p.actT >= 0.05 ? 'up' : null; }
  return null;
}
const canBackstep = p => !!backstepMode(p);
// 以 ↓ 结尾的 C 指令（格斗家 蹲伏 ↓↓+C）：输完指令时 ↓ 往往还按着，这时优先放技能、不当成后跳（↓+C）；技能在冷却 / 放不了就照常后跳
const downJumpCmd = (p, I) => CLASSES[p.cls].cmds.some(([seq, id, k]) => k === 'jump' && seq.length > 1 && seq[seq.length - 1] === 'd' && SKILLS[id] && !(p.cool[id] > 0)
  && skillUsable(p, id) && airOk(p, SKILLS[id]) && cmdMatch(I, seq, p.face, p, 'jump') && canCancelInto(p, id));
function doBackstep(p, mode) {
  if (mode === 'up') { p.bsCd = p.bsCdMax = BSUP_CD_SKILL; p.doAct(p.acts.back || BACKSTEP, { escape: true, invul: true }); return; }
  p.doAct(p.acts.back || BACKSTEP);
}
function escapeBackstep(p) {
  fxCancelGhost(p); p.interrupt(); p.stun = 0; p.z = 0; p.vz = 0; p.rot = 0; p.downHits = 0; p.juggle = 0; p.bounced = false; p.hitHeavy = false; p.techHold = false;
  p.bsCd = p.bsCdMax = BSUP_CD_HIT; resetCmb(p);
  p.doAct(p.acts.back || BACKSTEP, { escape: true, invul: true });
}
/* ---- 取消规则 ---- */
// 这一招打中过没有：打出 MISS 不算（近身判定先记 hitsDone 去重，hitAny = false 表示碰到了但还没真打中，engine/combat.js）
const hitOk = (p, a) => a.hitAny ?? p.hitsDone.size > 0;
// 当前动作能否被技能 id 打断
function canCancelInto(p, id) {
  if (p.st !== 'act' || !p.act) return true;
  const a = p.act, S = SKILLS[id];
  if (S && S.instant) return true;                                            // 无动作施放：不打断当前动作
  if (S && recastInstant(p, S)) return true;                                  // 无动作的再按（给召唤物下命令）：也不打断
  if (a.name === 'back') { const C = CLASSES[p.cls]; return !!(S && (S.air || (S.airIf && S.airIf(p)) || (C && C.airOk && C.airOk(p, S)))) && p.actT >= 0.06; }              // 后跳算空中：可以接空中技能
  const A = a.skill && SKILLS[a.skill];
  if (S && S.awaken && airOk(p, S) && awkCancelOk(p, a, A)) return true;                     // 觉醒（一 / 二 / 三觉）：可以打断普攻和大部分技能
  if (a.basic) {   // 强制：普攻随时可被攻击类技能取消；noForce(p) 按转职判断（格斗家 念气波只有气功师能取消普攻）；forceJob = 转职后只有这些转职能取消普攻（[] = 都不行，未转职不限），普攻自己的 links 里的照样能接（滑铲 → 浮空铲）
    if (S && S.forceJob && jobOf(p) && !S.forceJob.includes(jobOf(p)) && !(a.links && a.links.includes(id))) return false;
    return !(S && (typeof S.noForce === 'function' ? S.noForce(p) : (S.noForce ?? S.buff)));
  }
  if (A && A.awaken) return false;
  const L = a.links || (A && A.links);
  if (L && L.includes(id) && p.actT >= (a.linkFrom ?? (A && A.linkFrom) ?? 0) && (!(a.hitCancel ?? (A && A.hitCancel)) || hitOk(p, a))) return true;
  if (a.cancelable && a.cancelFrom !== undefined && p.actT >= a.cancelFrom) return true;   // 模式类动作（移动射击等）
  if (skillCancelOk(p, id)) { p._soft = null; p._gcancel = { a, id }; return true; }   // 通用后摇取消：命中后进入后摇就能接别的攻击技能（game/skill_cancel.js）；在职业柔化之前，后摇里取消不扣柔化次数
  const C = CLASSES[p.cls]; if (C && C.cancelHook && C.cancelHook(p, a, id)) { p._soft = { a, id }; return true; }   // 职业专属柔化（女漫游「花式枪术」等）；真放出来才扣次数（softCommit）
  return false;
}
// 觉醒取消（官方现版）：普攻和大部分技能施放中途都能直接切入觉醒；觉醒本身、没有技能归属的动作（摔倒 / 起身之类）、
// 动作或技能写了 noAwk（抓取演出这类中途切走会出问题的）不行；空中只切入能在空中放的觉醒（airOk 照常检查）
function awkCancelOk(p, a, A) {
  if (A && A.awaken) return false;
  if (!a.basic && !A) return false;
  return !(a.noAwk || (A && A.noAwk));
}
// 兼容旧调用：当前动作有没有可能被“某个”技能打断（AI 判断忙不忙用）
function canSkillCancel(p) { return p.st !== 'act' || !p.act || !!p.act.basic || !!p.act.links || !!p.act.cancelable; }
// 受击时才能放的技能：S.whenHit = true 或 fn(p) → 这个限制现在是否生效（例：战斗法师学了“实战型替身草人”后返回 false，平时也能放）；
// 限制生效时，只有 S.hitStates 里的状态（默认受击硬直 / 倒地）或受击后 S.hitWin 秒内能放；被抓、冰冻、眩晕时都不行
function whenHitOk(p, S) {
  if (!(typeof S.whenHit === 'function' ? S.whenHit(p) : !!S.whenHit)) return true;
  if ((p.status && (p.status.freeze || p.status.stun)) || p.st === 'held') return false;
  if ((S.hitStates || ['hit', 'down']).includes(p.st)) return true;
  return !!S.hitWin && game.t - (p.hurtT ?? -9) < S.hitWin;
}
// 空中 / 地面限制：空中只能放 air（或 airIf 满足）的技能，airOnly 的技能只能在空中放
function airOk(p, S) {
  const inAir = p.st === 'jump' || p.z > 2 || (p.st === 'act' && p.act && p.act.airOnly);
  if (!inAir) return !S.airOnly;
  const C = CLASSES[p.cls]; return !!(S.air || (S.airIf && S.airIf(p)) || (C && C.airOk && C.airOk(p, S)));   // 职业钩子：弹药专家有推进器次数时基础技能也能在空中放
}
// 技能现在能不能用（学会、转职、转职限制、前置条件、受击限制）：指令匹配时用来决定谁“占用”这个指令
function skillUsable(p, id) {
  const S = SKILLS[id]; if (!S || skillLvOf(p, id) <= 0) return false;
  if (isHuman(p) && !tierUnlocked(tierOf(S))) return false;
  if (!skillFits(p, S)) return false;
  if (S.req && S.req(p) !== true) return false;
  if (S.whenHit && !whenHitOk(p, S)) return false;
  return true;
}
// 再按技能键的“无动作”版本：S.recast.instant = true 或 fn(p)（只在 recast.ok(p) 时看）——人物不做动作、不打断当前动作（机械师 G-1 补射、G-3 召回……）
const recastInstant = (p, S) => !!(S.recast && S.recast.instant && S.recast.ok(p) && (typeof S.recast.instant !== 'function' || S.recast.instant(p)));
// 这一格现在按下去真正放的是哪一招（气功师分身 → 念气分身、散打闪步 → 瞬步、阿修罗领域里的三招……）：冷却 / MP 都看它的
const skillNow = (p, id) => { const S = SKILLS[id], m = S && S.morph ? S.morph(p) : null; return m && SKILLS[m] ? m : id; };
// 冷却圈的分母：决斗里有单独冷却的技能按决斗的算
const skillCdMax = (p, S) => { const F = evoFormOf(p, S.id); return (game.pvp && S.id === 'gb_retrace' ? 20 : (S.cd || 1) * (game.pvp && S.pvpCd ? S.pvpCd : 1)) * (p.cdMul || 1) * (F ? F.stackN && !S.charges ? F.reload : F.cd : 1); };
// 实际要花的 MP（算上职业的消耗修正：枪炮师「重火器精通」、臂铠……）：施放、技能格变灰、技能说明都用它
const skillMpOf = (p, id) => { const C = CLASSES[p.cls], F = evoFormOf(p, id); return Math.round((SKILLS[id].mp || 0) * (C && C.mpMul ? C.mpMul(p, id) : 1) * (F ? F.mp : 1)); };
function castSkill(p, id, viaCmd, key) {
  let S = SKILLS[id]; if (!S || !(S.act || S.instant) || S.passive) return false;
  const human = isHuman(p), slot = barOf(p).indexOf(id), flash = msg => { if (human && slot >= 0) ui.flashSlot(slot, msg); return true; };
  const id0 = id; if (S.morph) { const m = S.morph(p); if (m && m !== id && SKILLS[m]) { id = m; S = SKILLS[m]; } }   // 某些状态下同一个键放另一个技能（没学替代技能时用原技能的等级）
  const lv = skillLvOf(p, id) || skillLvOf(p, id0);
  if (lv <= 0) return flash('未学习');
  if (p.status && p.status.silence) return flash('被沉默');   // 站在沉默光环里（小怪特性 aura，game/mon_traits.js）
  if (!skillFits(p, S)) return flash(S.job && S.job !== jobOf(p) ? '未转职' : '无法使用');
  if (S.req) { const r = S.req(p); if (r !== true) return flash(typeof r === 'string' ? r : '条件不足'); }
  if (S.whenHit && !whenHitOk(p, S)) return flash('受击时才能用');
  if (S.noWtype && S.noWtype.includes(wtypeOf(p))) return flash('武器不符');
  if (human && !tierUnlocked(tierOf(S))) return flash('未觉醒');
  const dx0 = p._qFace || p.pad.dx();   // _qFace：普攻里先打好的指令，按打指令时的朝向放
  // 召唤物 / 放置物在场时再按技能键（召唤框架，见 docs/SKILLS_OFFICIAL_mage.md 第 6 节）：在冷却检查之前
  if (S.recast && S.recast.ok(p)) {
    if ((p.cool[id + '~'] || 0) > 0) return flash('冷却中');
    if (p.mp < (S.recast.mp || 0)) return flash('MP不足');
    p.cool[id + '~'] = S.recast.cd || 0.3; p.mp -= S.recast.mp || 0; dropBackInvul(p);
    const ev = evoFormOf(p, id) && p._evoLast && p._evoLast[id] || null, q = evoCur;   // 再按一次还是原来那一次施放的形态
    if (recastInstant(p, S)) { evoCur = ev; S.recast.act(lv, p); evoCur = q; const Ci = CLASSES[p.cls]; if (Ci.onCast) Ci.onCast(p, id, null, 'recast'); return true; }   // 不做动作、不改朝向
    if (dx0) p.face = dx0;
    evoCur = ev; p.doAct(S.recast.act(lv, p), { skill: id, lv, key: key || null, type: S.type || p.dmgType, ...(ev ? { evo: ev } : {}) }); evoCur = q;
    const Cr = CLASSES[p.cls]; if (Cr.onCast) Cr.onCast(p, id, p.act, 'recast'); return true;
  }
  if ((p.cool[id] || 0) > 0) return flash('冷却中');
  const Q = chargesOf(p, id); if (Q && Q.n < 1) return flash('装填中');
  const mp = skillMpOf(p, id);
  if (p.mp < mp) return flash('MP不足');
  if (!airOk(p, S)) return false;
  p.mp -= mp; p.cool[id] = S.cd * (p.cdMul || 1) * (game.pvp && S.pvpCd ? S.pvpCd : 1);
  if (Q) Q.n--;
  if (dx0) p.face = dx0;
  const extra = { skill: id, lv, key: key || null, type: S.type || p.dmgType }, F = evoFormOf(p, id), ev = F && evoNew(p, id, F);
  if (ev) extra.evo = ev; if (S.recast) (p._evoLast ??= {})[id] = ev || null;
  if (S.elem) extra.elem = S.elem;
  if (S.pvp) extra.pvp = S.pvp;
  if (S.speed || S.cast) extra.speed = S.speed || 'cspd';
  else if (!S.awaken && extra.type !== 'mag') extra.speed = 1 + (aspdOf(p) - (p.aspd0 || 1)) * 0.5;   // 物理技能：攻速一半生效（施法类技能看施放速度）；决斗里技能动作本来就按决斗攻速写的，只算武器和 BUFF 多出来的
  const prev = p.act, soft = p._soft, gc = p._gcancel; p._soft = null; p._gcancel = null; dropBackInvul(p);
  const q = evoCur; evoCur = ev || null;
  if (typeof S.instant === 'function') S.instant(lv, p, extra);
  else { if (p.st === 'hit' || p.st === 'down' || p.st === 'air') { p.interrupt(); p.stun = 0; } p.doAct(S.act(lv, p), extra); }
  evoCur = q;
  const C = CLASSES[p.cls]; if (soft && soft.a === prev && (soft.id === id || soft.id === id0) && C.softCommit) C.softCommit(p, prev, id);
  else if (gc && prev && gc.a === prev && (gc.id === id || gc.id === id0)) skillCancelCommit(p, prev, id);
  if (C.onCast) C.onCast(p, id, typeof S.instant === 'function' ? null : p.act);   // 职业的施放钩子：扣完 MP / 冷却 / 装填、动作开始之后调（枪炮师：重火器拔击、精通叠层）；无动作施放 act = null，再按（recast）第 4 个参数 'recast'
  if (ev) evoCast(p, ev);
  if (human) { p.lastSk = id; p.lastSkT = game.t; game.onSkill(id); bus.emit('skillUse', { id }); }
  return true;
}
const sortedCmds = C => C.cmdsSorted || (C.cmdsSorted = [...C.cmds].sort((a, b) => cmdRank(b[0]) - cmdRank(a[0]) || (SKILLS[b[1]] ? SKILLS[b[1]].cd : 0) - (SKILLS[a[1]] ? SKILLS[a[1]].cd : 0) || (SKILLS[b[1]] ? SKILLS[b[1]].lvReq : 0) - (SKILLS[a[1]] ? SKILLS[a[1]].lvReq : 0)));
// 技能窗口里锁定了指令（只能用快捷栏放）：自己看存档，联机决斗的对手看他带过来的（net/pvp.js）
const cmdLockedFor = (p, id) => isHuman(p) ? cmdLocked(id) : !!(p.kit && p.kit.cmdLock && p.kit.cmdLock[id]);
// 只看 2 个方向以上的指令
function tryLongCmd(p) {
  const I = p.pad;
  for (const [seq, id, k2] of sortedCmds(CLASSES[p.cls])) {
    if (cmdRank(seq) < 2) break;
    const key = CMD_KEY_OF[k2 || 'cmd'];
    if (!SKILLS[id] || id === p.act.skill || !I.buffered(key) || !cmdMatch(I, seq, p.face, p, key) || !skillUsable(p, id) || cmdLockedFor(p, id) || !airOk(p, SKILLS[id]) || (p.cool[id] || 0) > 0 || !canCancelInto(p, id)) continue;
    I.consume(key); return castSkill(p, id, true, key);
  }
  return false;
}
// 现在放不了、但马上就能放：在空中按了地面技能（落地就放）、冷却剩不到 0.3 秒。按键先留在缓冲里，不吞掉
const SOON_CD = 0.3;
const landIn = p => p.z > 0 ? (p.vz + Math.sqrt(p.vz * p.vz + 2 * GRAV * p.z)) / GRAV : 0;   // 还有多久落地
function skillSoon(p, id) {
  let S = SKILLS[id]; if (!S) return false;
  if (S.morph) { const m = S.morph(p); if (m && SKILLS[m]) { id = m; S = SKILLS[m]; } }
  if (!skillUsable(p, id) || (S.recast && S.recast.ok(p))) return false;
  const cd = p.cool[id] || 0; return cd > 0 ? cd <= SOON_CD : !airOk(p, S);
}
function trySkill(p) {
  const I = p.pad, bar = barOf(p);
  // 普攻里打出来、但不能取消普攻的多方向指令：记着，普攻一收招就放（不然 ↓→+Z 会掉到“单按 Z”、放出别的招）
  const Q = p._cmdQ;
  if (Q && (p.st === 'act' && p.act && !p.act.basic || !skillUsable(p, Q.id) || cmdLockedFor(p, Q.id))) p._cmdQ = null;
  else if (Q && canCancelInto(p, Q.id)) { p._cmdQ = null; p._qFace = Q.face; const ok = castSkill(p, Q.id, true, Q.key); p._qFace = 0; if (ok) return true; }
  // 里鬼：提前按的技能键 / Z 记在这一刀上，打完这一刀的几下再接（不会重启第一刀）；最后一刀之后再按 = 重新起手
  if (p.st === 'act' && p.act && p.act.rk && p.act.skill) {
    const a = p.act, key = 's' + bar.indexOf(a.skill);
    if (I.buffered(key)) { while (I.consume(key)); a.rkNext = key; }   // 停顿时连按攒下的几下只算一次，不然多出来的会把第一刀重新放出来
    if (a.follow && I.buffered('cmd')) { while (I.consume('cmd')); a.rkNext = 'cmd'; }
    if (!a.follow && a.rkNext && p.actT >= a.followWin[0]) return castSkill(p, a.skill, false, a.rkNext);
  }
  // 追加段（例如三段斩的第 2、3 段）：再按同一个技能键 / Z
  if (p.st === 'act' && p.act && p.act.follow && p.act.skill && p.actT >= p.act.followWin[0]) {
    const slot = bar.indexOf(p.act.skill);
    if (p.act.rkNext || (slot >= 0 && I.buffered('s' + slot)) || I.buffered('cmd')) {
      if (slot >= 0) I.consume('s' + slot); I.consume('cmd');
      const dx = I.dx(); if (dx && !(game.pvp && p.act.rk)) p.face = dx;   // 决斗里鬼：按住后是原地出刀，不转身
      const a = p.act, nx = a.follow(p); if (!nx) return false;
      p.doAct(nx, { skill: a.skill, lv: a.lv, key: a.key, type: a.type, elem: a.elem }); return true;
    }
  }
  // 技能栏（被取消规则挡住的按键留在缓冲里，0.3 秒内动作结束还能放出来）
  for (let i = 0; i < SKILL_SLOTS; i++) {
    const key = 's' + i, id = bar[i];
    if (!id || !I.buffered(key) || !canCancelInto(p, id) || skillSoon(p, id)) continue;
    while (I.consume(key));   // 等上一招收招时连按了几下：只放这一招，不把追加段也带出来
    if (castSkill(p, id, false, key)) return true;
  }
  // 指令：方向 + Z（cmd）/ Space（cmdB，Buff 类）/ X / C。同一指令只生效一个技能（千海天规则：基础冷却长的优先，一样长时学习等级高的优先）
  const L = sortedCmds(CLASSES[p.cls]);
  for (const key of CMD_KEYS) {
    if (!I.buffered(key)) continue;
    const claimed = new Set(); let blocked = false;
    for (const [seq, id, k2] of L) {
      const kk = CMD_KEY_OF[k2 || 'cmd'];
      if (kk !== key || !SKILLS[id] || !cmdMatch(I, seq, p.face, p, key)) continue;
      const sig = seq + '|' + kk; if (claimed.has(sig)) continue;
      if (!skillUsable(p, id) || (seq !== '' && cmdLockedFor(p, id))) continue;
      if (!airOk(p, SKILLS[id])) { if (cmdRank(seq) >= 2 && !SKILLS[id].airOnly && landIn(p) <= SOON_CD) { blocked = true; break; } continue; }   // 快落地时搓的地面招：留着，落地就放，不往下落到空中单按的招
      claimed.add(sig);
      if ((p.cool[id] || 0) > 0 && !(SKILLS[id].recast && SKILLS[id].recast.ok(p))) { if (p.cool[id] <= SOON_CD) { blocked = true; if (seq !== '') break; } continue; }   // 冷却快好了：留着按键等它，不往下落到“单按”的招
      if (!canCancelInto(p, id)) { if (p.act && p.act.basic && cmdRank(seq) >= 2) { I.consume(key); p._cmdQ = { id, key, face: I.dx() || p.face, t: clamp((p.act.dur - p.actT) / (p.act.spd || 1) + 0.1, CMD_HOLD, 0.8) }; return false; } blocked = true; continue; }
      I.consume(key);
      if (castSkill(p, id, seq !== '', key === 'cmdB' ? 'cmdB' : key)) return true;
    }
    if ((key === 'cmd' || key === 'cmdB') && !blocked) { I.consume(key); return false; }
  }
  return false;
}
// 技能动作中只看觉醒（技能栏按键 + 指令）：给自己处理输入的动作（onInput / keyLinks）用，别的动作走 trySkill
function tryAwk(p) {
  const I = p.pad, bar = barOf(p);
  for (let i = 0; i < SKILL_SLOTS; i++) { const id = bar[i], S = id && SKILLS[id]; if (!S || !S.awaken || !I.buffered('s' + i) || !canCancelInto(p, id)) continue; I.consume('s' + i); if (castSkill(p, id, false, 's' + i)) return true; }
  for (const [seq, id, k2] of CLASSES[p.cls].cmds) {
    const S = SKILLS[id], key = CMD_KEY_OF[k2 || 'cmd']; if (!S || !S.awaken || seq === '' || !I.buffered(key) || !cmdMatch(I, seq, p.face, p, key) || cmdLockedFor(p, id) || !skillUsable(p, id) || (p.cool[id] || 0) > 0 || !canCancelInto(p, id)) continue;
    I.consume(key); if (castSkill(p, id, true, key)) return true;
  }
  return false;
}
// 受击 / 倒地 / 被打浮空中：只看 whenHit 技能（技能栏按键 + 指令）
function tryWhenHit(p) {
  const I = p.pad, bar = barOf(p);
  for (let i = 0; i < SKILL_SLOTS; i++) { const id = bar[i], S = id && SKILLS[id]; if (!S || !S.whenHit || !I.buffered('s' + i) || !skillUsable(p, id) || (p.cool[id] || 0) > 0) continue; I.consume('s' + i); if (castSkill(p, id, false, 's' + i)) return true; }
  const C = CLASSES[p.cls];
  for (const [seq, id, k2] of C.cmds) {
    const S = SKILLS[id], key = CMD_KEY_OF[k2 || 'cmd']; if (!S || !S.whenHit || !I.buffered(key) || !cmdMatch(I, seq, p.face, p, key) || !skillUsable(p, id) || (p.cool[id] || 0) > 0) continue;
    I.consume(key); if (castSkill(p, id, seq !== '', key)) return true;
  }
  return false;
}
// 指令表第三项（按键）→ 输入动作名：省略 = Z（cmd）、'buff' = Space（cmdB）、'attack' = X、'jump' = C
// 空中 C（格斗家 空绞锤）：['', id, 'jump'] + 技能 air + airOnly——地面上按 C 照常起跳（airOk 挡住），空中按 C 才放；空中 ←→+C 同理写 ['bf', id, 'jump']
const CMD_KEY_OF = { cmd: 'cmd', buff: 'cmdB', attack: 'attack', jump: 'jump' };
const CMD_KEYS = ['cmdB', 'cmd', 'attack', 'jump'];
// 指令优先级：长指令 > 按住方向 > 单方向 > 无方向
const cmdRank = s => s === 'hold' || s === 'holdd' || s === 'holdu' ? 1.5 : s === 'hit' ? 0.5 : s === '' ? 0 : s.length + (s.length === 1 ? 0.2 : 0);
const CMD_HOLD = 0.4;   // 普攻里打出的指令至少记这么久（这一下普攻还没收招就记到收招，最多 0.8 秒；动作时间，顿帧不算）
const HIT_WIN = 1;   // 「(被击时) Z」：受击 / 倒地中，或受击后 1 秒内
const HOLD_MIN = 0.18;   // 「按住 ↓ + Z」/「按住 ↑ + Z」（holdd / holdu，格斗家 前踢）：方向键要先按住这么久（避免和 ↓+Z / ↑+Z 抢指令）
function cmdMatch(I, seq, face, p, key) {   // key：哪个按键触发的；按它按下那一刻的方向判（engine/core.js frame）
  if (seq === '') return true;
  const b = key && I.pressOf(key); if (b && b.face) face = b.face;   // 前 / 后也按按下那一刻的朝向算：等的时候走动、转身了，↓← 不能变成 ↓→
  if (seq === 'hit') return !!p && (p.st === 'hit' || p.st === 'down' || game.t - (p.hurtT ?? -9) < HIT_WIN);
  const fw = face > 0 ? 'right' : 'left', bw = face > 0 ? 'left' : 'right';
  if (seq === 'hold') return b ? b.on[fw] : I.is(fw);
  if (seq === 'holdd') return (b ? b.held.down : I.heldFor('down')) >= HOLD_MIN;
  if (seq === 'holdu') return (b ? b.held.up : I.heldFor('up')) >= HOLD_MIN;
  if (seq.length === 1) { const d = { f: fw, b: bw, u: 'up', d: 'down' }[seq]; return (b ? b.on[d] : I.is(d)) || I.command(seq, face, 0.45, b); }
  return I.command(seq, face, 0.45, b);
}
