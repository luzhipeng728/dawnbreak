/* =====================================================================
   技能后摇取消（DNF 式，所有职业通用、数据驱动）：技能命中以后，进入后摇就能直接放别的攻击技能，不用等后摇放完
   官方依据见 docs/SKILLS_OFFICIAL_common.md §5.3：取消是“命中确认 + 后摇”（冰结师 2015 改版、战斗法师 2024「尼巫的战术」），
   被取消的技能后面的打击直接没了；有的技能不能被取消（例：韩服 이단심판관「차륜형」）；决斗场里技能连携 / 取消会加冷却（Nexon 결투장 패치）。
   规则（canCancelInto 里，在 links 白名单 / 模式动作之后、职业柔化 cancelHook 之前）：
     从：当前是技能动作（不是普攻 / 觉醒 / 抓取中 / 蓄力中 / 3 秒以上的持续动作），而且这一招已经打中过（近身判定 hitsDone，或这一招放出的投射物 / 直接 applyHit 打中）
     时机：actT ≥ 取消点。默认 = 最后一个攻击判定结束 / 最后一个事件（事件里出手：instantHit、放子弹、换一组判定）里更晚的那个 + 0.05 秒；
           都没有取 60%；不超过动作时长的 80%（动作中途改 hits 的每帧现算）；伤害写在 update 里的招另有实测表 SETTLE_K
     到：别的攻击技能（不是同一个、不是 BUFF / 姿态 / 被动 / 无动作施放；觉醒另有 awkCancelOk）
       命中确认后也可以桥接回一段普攻，形成“普攻 → 技能 → 普攻”的自然循环；觉醒 / 抓取 / 蓄力动作不开放这条桥接。
   数据字段（写在 SKILLS[id] 或动作上，动作上的优先）：
     cancelAt: 秒      这一招的取消点（覆盖默认）；cancelAt: false 或 noCancel: true = 这一招不能被通用取消
     cancelNoHit: true 不需要命中也能在取消点之后取消（位移 / 设置类）
     noCancelInto: true 不能用来取消别的技能（例：需要完整起手的大招）
     pvpNoCancel / pvpNoCancelInto：只在决斗里禁用（SKILL_CANCEL.pvp = false 整个决斗关掉）
   决斗：通过通用取消放出来的技能冷却 ×pvpCdMul（官方：决斗场连携取消加冷却）。AI 判断“忙不忙”的 canSkillCancel 不变，AI 打法和决斗平衡不受影响
   关掉：网址加 ?nocancel（对比手感用）
   ===================================================================== */
const SKILL_CANCEL = { on: !PARAMS.has('nocancel'), pvp: true, after: 0.05, grabAfter: 0.12, maxK: 0.8, noHitK: 0.6, longDur: 3, pvpCdMul: 1.2, moveK: 0.4, moveHold: 0.12 };
// 伤害写在动作的 update 里、或者最后一下晚于 80% 的招：上面的默认算法看不到，取消点会落在中间，后面的伤害就丢了。
// 这里写实测的“最后一下打完”占动作时长的比例（按比例写，蓄力 / 加长的版本也对得上），取消点不早于它。怎么量、怎么查漏见 docs/SKILL_FLOW.md；test/skill_flow.mjs 会逐招检查
const SETTLE_K = {
  phantom: 0.99, wm_meteor: 0.84, wm_mukei: 0.85, sb_tomb: 0.92,
  g_gatling: 0.85, g_m3: 0.91, g_dust: 0.66, g_chain1: 0.84, g_rapid: 0.91, g_multi: 0.78, g_suppress: 0.89, g_ruin: 0.63,
  gl_flame: 0.96, gl_plasma: 0.91,
  pm_breakout: 0.83, en_lovesting: 0.97,
  mg_eel: 0.82,
  el_quake: 0.91, el_symphony: 0.87,
  bm_double: 0.96, bm_press: 1, bm_light: 1,
  fn_pillar: 0.92, fn_moon: 0.86,
  fg_blacktornado: 0.75, fg_basalt: 0.73,
  pc_judge: 0.83,
  pi_cork: 0.76, pi_hurricane: 0.78,
  pe_star: 0.49, pe_chaos: 0.76, pe_spin: 0.86, pe_seven: 0.8,
  pa_render: 0.77, pa_wheel: 0.8, pa_fist: 0.72, pa_howl: 0.63, pa_stream: 0.7,
};
const holdAct = a => !!a.hold && typeof a.hold !== 'function';   // hold: true = 按住型招式；抓取招的 hold 是“被抓的人摆在哪”的函数，不算
const scVal = (a, A, k) => a[k] !== undefined ? a[k] : A ? A[k] : undefined;
// 这一招的取消点（动作时间，和 actT 同单位）；null = 不能通用取消
function skillCancelAt(a, A) {
  if (!a || !A || A.awaken || a.basic) return null;
  if (scVal(a, A, 'noCancel') || scVal(a, A, 'cancelAt') === false) return null;
  const dur = a.dur || 0, at = scVal(a, A, 'cancelAt');
  if (typeof at === 'number') return at;
  if (!(dur > 0) || dur >= SKILL_CANCEL.longDur || holdAct(a) || (a.charge && !a.chargeDone)) return null;   // 蓄力：松开以后和普通技能一样
  const grab = a.gotGrab || a.netGrab;   // 抓到了人：松手（扔出去）以后才算后摇（gotGrab / relT 由 combat.js startGrab / ungrab 记；netGrab = 联机决斗里抓的是对手的影子，net/pvp.js）；没抓到、但后面的打击打中了：和普通技能一样
  if (grab && a.relT === undefined) return null;
  let t = -1;   // 判定和事件都算（事件里常有 instantHit / 放子弹 / 中途换一组判定），取最晚的；动作里中途改 hits 的，每次现算
  if (a.hits) for (const h of a.hits) t = Math.max(t, h.t1);
  if (a.events) for (const ev of a.events) if (ev.t <= dur) t = Math.max(t, ev.t);
  if (t < 0) t = dur * SKILL_CANCEL.noHitK - SKILL_CANCEL.after;
  const k = SETTLE_K[a.name]; t = k ? Math.max(t + SKILL_CANCEL.after, dur * k) : Math.min(t + SKILL_CANCEL.after, dur * SKILL_CANCEL.maxK);
  return grab ? Math.max(t, a.relT + SKILL_CANCEL.grabAfter) : t;
}
// 能当“取消进去”的技能：攻击技能
function skillCancelTarget(p, id, A) {
  const S = SKILLS[id];
  if (!S || !S.act || S.passive || S.awaken || S.buff || S.noCancelInto || (A && id === p.act.skill)) return false;
  const k = S.ai && S.ai.kind; if (k === 'buff' || k === 'stance' || k === 'mode') return false;
  return !(typeof S.noForce === 'function' ? S.noForce(p) : S.noForce);
}
function skillCancelOk(p, id) {
  if (!SKILL_CANCEL.on || p.st !== 'act' || !p.act) return false;
  const a = p.act, A = a.skill && SKILLS[a.skill];
  if (!A || p.grabbed || a.charging) return false;
  if (game.pvp && (!SKILL_CANCEL.pvp || scVal(a, A, 'pvpNoCancel') || (SKILLS[id] && SKILLS[id].pvpNoCancelInto))) return false;   // 决斗单独开关 / 单个技能决斗里不能取消（官方：决斗场部分后摇取消禁用）
  const at = skillCancelAt(a, A); if (at === null || p.actT < at) return false;
  if (!scVal(a, A, 'cancelNoHit') && !hitOk(p, a)) return false;
  return skillCancelTarget(p, id, A);
}
// 命中确认后的“技能 → 普攻”桥接：只复用通用取消窗口，不改变伤害 / 冷却，避免技能收招时连招被硬切断。
function skillCancelBasicOk(p) {
  if (!SKILL_CANCEL.on || p.st !== 'act' || !p.act || !p.act.skill || !p.acts || !p.acts.atk1) return false;
  const a = p.act, A = SKILLS[a.skill];
  if (!A || A.awaken || a.basic || a.charging || holdAct(a) || p.grabbed || scVal(a, A, 'noBasicCancel')) return false;
  if (game.pvp && (scVal(a, A, 'pvpNoCancel') || scVal(a, A, 'pvpNoBasicCancel'))) return false;
  const at = skillCancelAt(a, A);
  return at !== null && p.actT >= at && hitOk(p, a);
}
// 命中后的后摇里也能跳 / 走（官方 2024-03 平衡：「施放后的僵直可以通过移动或攻击强制中断」）。走比接技能晚一点，留出看得见的收招动作
function skillMoveCancel(p, dx, dy) {
  const a = p.act; if (!a || !a.skill || a.basic || a.airOnly || p.z > 0 || p.brain) return false;   // AI 不走：追人时一直按着方向，会把自己的收招全走断（联机对手没有 brain，和真人一样，两边结果才一致）
  const dir = dx + dy * 3; if (a._mvD !== dir) { a._mvD = dir; a._mvT = p.actT; }   // 同一个方向从什么时候开始按的
  if (!skillCancelBasicOk(p)) return false;
  if (p.pad.buffered('jump')) return !p.pad.is('down');   // ↓+C 是后跳，留给后跳自己判断
  if (!dir || p.actT - a._mvT < SKILL_CANCEL.moveHold * (a.spd || 1)) return false;   // 按住一会儿才算要走：搓 ↓←+Z 时点的那一下 ← 不能先走动、转身，把指令搓反
  if (a.follow && p.actT <= a.followWin[1]) return false;   // 还能按追加段：不走
  const at = skillCancelAt(a, SKILLS[a.skill]); return p.actT >= at + (a.dur - at) * SKILL_CANCEL.moveK;
}
function tryBasicCancel(p) {
  if (!skillCancelBasicOk(p) || !p.pad.buffered('attack')) return false;
  const from = p.act.skill;
  p.pad.consume('attack');
  const dx = p.pad.dx ? p.pad.dx() : 0; if (dx) p.face = dx;
  p.doAct(p.acts.atk1, { viaCancel: from, comboLink: from });
  p.cancelN = (p.cancelN || 0) + 1;
  return true;
}
// castSkill 放出来以后（p._gcancel 是 canCancelInto 放行时记下的）：决斗冷却加成、计数
function skillCancelCommit(p, prev, id) {
  if (game.pvp && p.cool[id] > 0) p.cool[id] *= SKILL_CANCEL.pvpCdMul;
  p.cancelN = (p.cancelN || 0) + 1;
  if (p.act) p.act.viaCancel = prev.skill || true;
}
// 命中确认：投射物记下是哪一招放出的；这一招还在放的时候打中了就算这一招命中（近身判定本来就记在 hitsDone）
{ const sp0 = spawnProj; spawnProj = function (o) { const pr = sp0(o); if (pr && o && o.owner && o.owner.act && pr.srcAct === undefined) pr.srcAct = o.owner.act; return pr; }; }
{ const ah0 = applyHit; applyHit = function (a, t, h, opt) {
  const r = ah0(a, t, h, opt);
  if (r && a && a.fighter && a.act && a.act.skill && t && t !== a && t.team !== a.team) {
    const src = opt && opt.proj ? opt.srcProj : null;
    if (!opt || !opt.proj || !src || src.srcAct === a.act) a.act.hitAny = true;
  }
  if (r && a && a.summon && a.act && a.act.hitGroup && a.owner && a.owner.act && a.owner.act.hitGroup === a.act.hitGroup) a.owner.act.hitAny = true;   // 和本体同一招的幻鬼打中了 = 这一招打中了（剑影 共鸣）
  return r;
}; }
// 自己处理输入的动作（onInput：连按追加、待命派生……；keyLinks）会吞掉技能键：后摇取消先过一遍（只认通用取消放行的技能，觉醒走 tryAwk）
function tryCancelSkill(p) {
  if (!SKILL_CANCEL.on || p.st !== 'act' || !p.act || !hitOk(p, p.act)) return false;
  const I = p.pad, bar = barOf(p), a = p.act;
  const go = (id, key, viaCmd) => { if (!skillCancelOk(p, id) || !skillUsable(p, id) || (p.cool[id] || 0) > 0 || !airOk(p, SKILLS[id])) return false; I.consume(key); p._gcancel = { a, id }; return castSkill(p, id, viaCmd, key); };
  for (let i = 0; i < SKILL_SLOTS; i++) { const id = bar[i]; if (id && SKILLS[id] && !SKILLS[id].awaken && I.buffered('s' + i) && go(id, 's' + i, false)) return true; }
  for (const [seq, id, k2] of CLASSES[p.cls].cmds) { const key = CMD_KEY_OF[k2 || 'cmd']; if (seq !== '' && SKILLS[id] && !SKILLS[id].awaken && !cmdLockedFor(p, id) && I.buffered(key) && cmdMatch(I, seq, p.face, p, key) && go(id, key, true)) return true; }
  if (!p.act.onInput && !p.act.keyLinks && tryBasicCancel(p)) return true;
  return false;
}
// 没有 onInput / keyLinks 的普通技能也要走同一条桥接；原 trySkill 仍负责技能栏 / 指令 / 追加段。
{ const ts0 = trySkill; trySkill = function (p) { if (ts0(p)) return true; return tryBasicCancel(p); }; }
