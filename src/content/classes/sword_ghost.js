/* =====================================================================
   转职：剑影（鬼剑士，jobId ghostblade）—— 国服现版对齐（docs/SKILLS_OFFICIAL_sword.md 第 7 节）
   濒死时被冤魂“幻鬼”附身、两个灵魂共存一体的剑士。物理百分比，只用太刀（本作不限制）。
   三大体系：
     剑术（本体出手）：鬼连击（+极）、鬼连牙、魂破斩、冥灵断魂斩；鬼步准备姿势中按剑术技能 = 换成该技能的收尾，伤害打在鬼步路径上的所有敌人
     幻鬼（幻鬼出手）：一闪、连击、回天；在剑术技能（和剑影形态的三段刃）施放中按下 = 无动作叠加
     共鸣（本体 + 幻鬼一起）：离魂一闪、鬼灵斩；同一个敌人只结算一次（hitGroup）；幻鬼已分离时在它自己的位置同步出招
   幻鬼 = 召唤框架的 follower（不可被攻击、半透明 0.82）；幻鬼步：瞬移到幻鬼的位置（移动中无敌，到达后再无敌 0.5 秒）
   ===================================================================== */
const GB_COL = '#8fd0ff', GB_DEEP = '#4a8ad8';
const gbJob = p => jobOf(p) === 'ghostblade';
const gbLv = (p, id) => (gbJob(p) ? skLv(p, id) : 0);
const GB_SWORD = new Set(['gb_chain', 'gb_fang', 'gb_break', 'gb_behead']);   // 剑术技能
let gbInSword = p => p.st === 'act' && !!p.act && (GB_SWORD.has(p.act.skill) || (p.act.skill === 'triple' && gbLv(p, 'gb_ghostman') > 0) || !!p.act.gbStep);
const gbPhantom = p => summonsOf(p, 'gb_phantom')[0] || null;
const gbPhantomBusy = p => { const s = gbPhantom(p); return !!(s && s.st === 'act' && s.act && !s.act.linger); };

/* ---- 幻鬼（独立精灵 art/final/spr/phantom，16 帧）---- */
const PHANTOM_ANIMS = {
  idle: [['pfloat', 0]], walk: [['pfloat', 0]], run: [['pdash1', 0]], pAppear: [['pappear', 0], ['pfloat', 0.22]], pVanish: [['pvanish', 0]],
  pDash: [['pdash1', 0], ['pdash2', 0.2]], pRend: [['prend1', 0], ['prend2', 0.1], ['prend1', 0.2], ['prend2', 0.3], ['prend3', 0.42]],
  pSpin: { fps: 10, frames: ['pspin1', 'pspin2'] }, pIai: [['piai1', 0], ['piai2', 0.32]], pDive: [['pdive1', 0], ['pdive2', 0.22]], pCross: [['pdash1', 0], ['pcross', 0.08]], pSeal: [['pseal', 0]],
};
let PHANTOM_CLIPS = null;
function phantomClips() {   // 逐帧精灵只需要片段名（__name）和时长；姿势用站姿占位
  if (PHANTOM_CLIPS) return PHANTOM_CLIPS;
  PHANTOM_CLIPS = {};
  for (const n in PHANTOM_ANIMS) { const A = PHANTOM_ANIMS[n]; const c = A.frames ? { dur: A.frames.length / A.fps, loop: true, keys: [k(0, POSE.idle)] } : { dur: A[A.length - 1][1] + 2, keys: [k(0, POSE.idle)] }; Object.defineProperty(c, '__name', { value: n }); PHANTOM_CLIPS[n] = c; }
  for (const n of ['hit', 'hit2', 'air', 'down', 'getup', 'held', 'jump']) PHANTOM_CLIPS[n] = PHANTOM_CLIPS.idle;
  return PHANTOM_CLIPS;
}
function phantomModel() {
  const m = new SpriteModel('phantom', { _: 'pfloat', idle: 'pfloat' }, PHANTOM_ANIMS), d0 = m.draw.bind(m);
  m.draw = (c, pose, t, opts) => { const g = c.globalAlpha; c.globalAlpha = g * 0.82; d0(c, pose, t, opts); c.globalAlpha = g; };   // 半透明（只改 globalAlpha，不用滤镜）
  return m;
}
defSummon('gb_phantom', { kind: 'follower', name: '幻鬼', tags: ['phantom'], max: 1, over: 'oldest', life: 2, keepRoom: false, speed: 0, w: 13, d: 12, h: 104, col: GB_COL, bundle: 'phantom',
  model: () => phantomModel(), clips: phantomClips(), type: 'phys',
  ai: s => { if (!s.act) { s.vx = s.vy = 0; s.setState('idle'); } },
  onSpawn: s => { fxSpr('ghost', s.x, s.y, 50, { w: 70, dur: 0.3, col: GB_COL, alpha: 0.6 }); s.retraceOk = true; },
  onEnd: (s, why) => { if (why !== 'owner' && why !== 'room') { fxSpr('ghost', s.x, s.y, 50, { w: 80, dur: 0.35, col: GB_COL, alpha: 0.5, grow: [1, 1.3] }); fxDust(s.x, s.y, 3, 12, '#9fb8d8'); } } });
// 让幻鬼出招：没有就在 (x, y) 现身；已分离就打断当前动作原地出招。出完停留 linger 秒（可以幻鬼步）后消失
function gbPhantomDo(p, lv, act, o = {}) {
  let s = gbPhantom(p);
  const x = o.x ?? (s ? s.x : p.x + p.face * 40), y = o.y ?? (s ? s.y : p.y);
  if (!s) { s = summon(p, 'gb_phantom', { x, y, lv, life: act.dur + (o.linger ?? 1) }); if (!s) return null; s.play('pAppear', true); }
  else { s._evo = evoCur || null; if (o.x !== undefined) s.warp(x, y); s.lifeT = 0; s.life = act.dur + (o.linger ?? 1); }
  s.face = o.face ?? p.face; s.retraceOk = true; s.lv = lv;
  summonAct(s, { ...act, onEnd: (e, intr) => { if (act.onEnd) act.onEnd(e, intr); if (!intr && !e.gone) e.doAct({ name: 'linger', clip: 'idle', dur: o.linger ?? 1, linger: true }); } });
  return s;
}

/* ---- 被动 ---- */
defSkill('gb_ghostman', { name: '鬼人化', cls: 'sword', job: 'ghostblade', lvReq: 15, maxLv: 1, mp: 0, cd: 0, type: 'phys', passive: true, col: '#7aa8d8',
  desc: '【被动】与幻鬼共存一体：普攻变为剑影专属的 4 段斩（第 4 段挑空），跑攻一次出手自带 2 下且之后可以直接接技能；鬼斩变为剑影形态（无属性）；三段刃更快更远，施放中可以叠加幻鬼技能；后跳中按 X 可以空中斩（冷却 2 秒）。' });
defSkill('gb_katana', { name: '剑影太刀精通', cls: 'sword', job: 'ghostblade', lvReq: 16, mp: 0, cd: 0, type: 'phys', passive: true, col: '#8ab0d8',
  desc: '【被动】精通太刀：攻击力、命中率提高。', infoExtra: lv => [['攻击力', '+' + pct(0.03 + 0.006 * lv)]] });
defSkill('gb_power', { name: '幻鬼之力', cls: 'sword', job: 'ghostblade', lvReq: 17, mp: 0, cd: 0, type: 'phys', passive: true, col: '#6ab8ff',
  desc: '【被动】借用幻鬼的力量：攻击速度、移动速度、物理暴击率、暴击伤害提高。', infoExtra: lv => [['攻速 / 移速', '+' + pct(0.02 + 0.004 * lv)], ['暴击率', '+' + pct(0.01 + 0.003 * lv)], ['暴击伤害', '+' + pct(0.02 + 0.005 * lv)]] });
defSkill('gb_chainex', { name: '鬼连击：极', cls: 'sword', job: 'ghostblade', lvReq: 18, maxLv: 1, mp: 0, cd: 0, type: 'phys', passive: true, col: '#9fd8ff',
  desc: '【被动】鬼连击的最后一击之后，召出第二把蓝色的灵魂刀追加一记强力上挑（伤害随鬼连击等级）。' });
defSkill('gb_resonance', { name: '双魂共鸣', cls: 'sword', job: 'ghostblade', lvReq: 18, mp: 30, cd: 5, type: 'phys', buff: true, col: '#6aa8ff',
  desc: '【BUFF · 持续时间无限】本体与幻鬼的灵魂共鸣：普攻、鬼斩、三段刃和转职技能的攻击力提高。施放时霸体，后摇较长。', ai: { kind: 'buff', core: true },
  infoExtra: lv => [['攻击力', '+' + pct(0.2 + 0.02 * lv)]],
  act: (lv) => ({ name: 'gb_resonance', clip: 'focus', dur: 0.8, superArmor: true, noCounter: true, onStart: e => { const v = 0.2 + 0.02 * lv;   // 官方：只加成普攻、鬼斩、三段刃和转职技能，通用技能不加
    e.buffs.gb_resonance = { t: 9999, get dmg() { const a = e.act, id = a && a.skill; return !a || a.basic || a.gbStep || !id || id === 'ghost' || id === 'triple' || (SKILLS[id] && SKILLS[id].job === 'ghostblade') ? v : 0; } }; sfx.buff(); fxAura(e, GB_COL, 1.2); gbPhantomDo(e, lv, { name: 'pRes', clip: 'pSeal', dur: 0.6 }, { x: e.x - e.face * 40, y: e.y, linger: 0.2 }); } }) });

/* ---- 鬼人化：普攻 4 段、跑攻一次 2 下、后跳中空中斩 ---- */
const SWORD_ACTS_GB = { ...SWORD_ACTS,
  atk1: { name: 'atk1', dur: 0.46, basic: true, speed: 'aspd', chain: [0.295, 0.46], next: 'atk2', move: [[0.055, 0.18, 58]], hits: [HB(0.14, 0.21, [0, 94, 32, 18, 100], 0.95, { stun: 0.3, knock: 100, hs: 0.07, airV: 260 })], events: [slashAt(0.11, { a0: -2.4, a1: 0.7, r: 72, w: 14, off: [14, 58], col: GB_COL })] },
  atk2: { name: 'atk2', dur: 0.46, basic: true, speed: 'aspd', chain: [0.285, 0.46], next: 'atk3', move: [[0.07, 0.22, 44]], hits: [HB(0.18, 0.25, [0, 94, 32, 18, 110], 1.0, { stun: 0.32, knock: 100, hs: 0.07, airV: 200 })], events: [slashAt(0.145, { a0: 1.0, a1: -2.1, r: 72, w: 14, off: [12, 56], col: GB_COL })] },
  atk3: { name: 'atk3', clip: 'rk1', dur: 0.44, basic: true, speed: 'aspd', chain: [0.3, 0.44], next: 'atk4', move: [[0.055, 0.195, 80]], hits: [HB(0.14, 0.22, [0, 100, 34, 10, 110], 1.1, { stun: 0.36, knock: 100, hs: 0.07, airV: 270 })], events: [slashAt(0.11, { a0: -2.6, a1: 0.5, r: 78, w: 16, off: [12, 56], col: GB_COL })] },
  atk4: { name: 'atk4', clip: 'rk3', dur: 0.7, basic: true, speed: 'aspd', move: [[0.045, 0.21, 61]], hits: [HB(0.085, 0.16, [0, 102, 34, 0, 130], 0.6, { stun: 0.4, knock: 20, hs: 0.07, airV: 280 }), HB(0.235, 0.32, [0, 102, 34, 0, 130], 0.8, { launch: 240, knock: 40, hs: 0.1, heavy: true })], events: [slashAt(0.075, { a0: 1.4, a1: -1.9, r: 82, w: 20, off: [10, 50], col: GB_COL, heavy: true })] },
  // 官方（namu 검귀/스킬「귀인」）：대쉬 공격이 한번에 2타격 —— 一次跑攻自带两下（冲刺斩 + 回身补斩），不再要多按一次 X；跑攻后直接接技能（普攻本来就可被技能取消）；学了连突刺仍可接通用 dash2
  dash: { ...SWORD_ACTS.dash, dur: 0.84, chain: [0.42, 0.84], next: SWORD_ACTS.dash.next, move: [[0, 0.36, 303], [0.42, 0.54, 167]],
    hits: [HB(0.16, 0.36, [0, 74, 30, 30, 90], 0.7, { stun: 0.45, knock: 60, hs: 0.07, heavy: true }), HB(0.46, 0.56, [-10, 106, 34, 10, 110], 1.3, { knock: 200, stun: 0.5, hs: 0.07, heavy: true })],
    events: [...SWORD_ACTS.dash.events, evAt(0.41, e => e.play('rk2', true)), slashAt(0.45, { a0: 0.8, a1: -2.4, r: 84, w: 18, off: [0, 55], col: GB_COL })] },
  back: { ...SWORD_ACTS.back, update: e => {
    if (e.actT > 0.04 && e.pad.buffered('attack') && !(e.cool.gb_airslash > 0)) { e.pad.consume('attack'); e.cool.gb_airslash = 2; dropBackInvul(e);
      e.doAct({ name: 'gb_airslash', clip: 'backslash', dur: 0.42, noCounter: true, lowGrav: 0.7, hits: [HB(0.05, 0.16, [-10, 96, 34, -40, 100], 1.4, { spike: 300, bounce: 0.4, knock: 50, hs: 0.07 })], events: [slashAt(0.04, { a0: -2.6, a1: 1.4, r: 80, w: 18, off: [12, 50], col: GB_COL })], onLand: x => x.endAct() }); return; }
    SWORD_ACTS.back.update(e);
  } },
};
// 鬼人化普攻：本体斩后幻鬼（半透明剑影）在身后补一道小斩（纯表现：不召唤幻鬼实体、不出判定、不影响幻鬼技能的占用 / 回溯状态）
function gbEcho(t, o) {
  return [slashAt(t, { ...o, col: GB_COL, silent: true, r: o.r * 0.9, w: o.w * 0.8 }),
    evAt(t, e => fxSpr('ghost', e.x - e.face * 34, e.y, 50, { w: 70, dur: 0.22, col: GB_COL, alpha: 0.35, flip: e.face < 0 }))];
}
for (const [k, t, o] of [['atk1', 0.19, { a0: 0.9, a1: -1.6, off: [-10, 52], r: 70, w: 14 }], ['atk2', 0.23, { a0: -2.0, a1: 0.9, off: [-10, 52], r: 70, w: 14 }],
  ['atk3', 0.19, { a0: 0.8, a1: -2.0, off: [-12, 52], r: 76, w: 16 }], ['atk4', 0.22, { a0: -2.4, a1: 1.0, off: [-12, 50], r: 80, w: 18 }]])
  SWORD_ACTS_GB[k] = { ...SWORD_ACTS_GB[k], events: [...SWORD_ACTS_GB[k].events, ...gbEcho(t, o)] };
// 决斗版（韩服 S7 决斗场开放剑影时的改动）：普攻 / 跑攻 / 跳攻范围缩小，第 2 刀打不到倒地的，第 3 刀僵直减少，跑攻后摇变长（公告只写方向，缩 8% / 僵直 −15% / 后摇 +0.12 秒是本作取值）
const gbNarrow = (A, o = {}) => ({ ...A, hits: (A.hits || []).map(h => ({ ...h, box: [h.box[0], h.box[1] * 0.92, h.box[2] * 0.92, h.box[3], h.box[4]], ...o })) });
const SWORD_ACTS_GB_PVP = { ...SWORD_ACTS_GB, atk1: gbNarrow(SWORD_ACTS_GB.atk1), atk2: gbNarrow(SWORD_ACTS_GB.atk2, { noPvpOtg: true }), atk3: gbNarrow(SWORD_ACTS_GB.atk3, { stunX: 0.85 }), atk4: gbNarrow(SWORD_ACTS_GB.atk4),
  dash: { ...gbNarrow(SWORD_ACTS_GB.dash), dur: 0.96, chain: [0.42, 0.96] } };
for (const k of ['jatk', 'jatk2', 'jatk3']) if (SWORD_ACTS_GB[k] && SWORD_ACTS_GB[k].hits) SWORD_ACTS_GB_PVP[k] = gbNarrow(SWORD_ACTS_GB[k]);
SWORD_ACT_PICK.push(p => gbJob(p) && gbLv(p, 'gb_ghostman') ? (game.pvp ? SWORD_ACTS_GB_PVP : SWORD_ACTS_GB) : null);

/* ---- 鬼步：进入准备姿势（霸体，最多 3 秒）。按 X / Z 瞬间向前闪过（穿过敌人，路径上 3 段伤害）；按剑术技能 = 换成该技能的收尾，伤害打在路径上的所有敌人；C 取消 ---- */
const GB_STEP = 330, gbStepLen = () => game.pvp ? 270 : GB_STEP;   // 决斗：突进距离缩短（韩服 S7）
function gbPath(p, x0, x1, fn) { const lo = Math.min(x0, x1) - 20, hi = Math.max(x0, x1) + 20; for (const t of ents) if (hittable(p, t) && t.x >= lo && t.x <= hi && Math.abs(t.y - p.y) < (gbLv(p, 'gb_bloom') > 0 ? 65 : 52) && t.z < 140 && (t.st !== 'down')) fn(t); }
function gbDash(e, dist) {   // 肉眼不可见的速度前冲：直接位移，残影 + 刀光
  const R = game.room, x0 = e.x, x1 = R ? clamp(e.x + e.face * dist, R.x0 + e.w, R.x1 - e.w) : e.x + e.face * dist;
  fxAfterimage(e, GB_COL); fxStreak({ x: x0, y: e.y, z: e.z + 58, face: e.face, len: Math.abs(x1 - x0) + 40, w: 16, col: GB_COL, dur: 0.25 }); sfx.iai();
  e.x = x1; if (game.pvp) e.superArmor = Math.max(e.superArmor, 0.2); else e.invul = Math.max(e.invul, 0.2); return [x0, x1];   // 决斗里移动中是霸体、不是无敌（韩服 S7）
}
// 鬼步收尾（剑术技能的鬼步形态）：瞬移 + 把该技能的全部伤害打在路径上的敌人 + 收尾动作
function gbStepFinish(lv, p, o) {
  return { name: 'gbStep_' + o.id, clip: o.clip || 'rk2', dur: o.dur || 0.5, noCounter: true, superArmor: true, gbStep: true, cancelable: true, cancelFrom: 0.22,
    onStart: e => { const [x0, x1] = gbDash(e, gbStepLen()); e.act.path = [x0, x1]; fxSlashOn(e, { col: '#e8f8ff', a0: -2.6, a1: 0.9, r: 96, w: 20, off: [10, 56] });
      game.after(0.08, () => { if (e.dead) return; cam.shake = Math.max(cam.shake, o.shake || 6); sfx.hit('crit', true);
        gbPath(e, x0, x1, t => { applyHit(e, t, { dmg: o.pow(lv), sure: true, hs: 0.12, big: 1.6, col: o.col || '#e8f8ff', ...o.hit }, { proj: true }); fxSlashX(t.x, t.y, t.z + 50, 118, '#3a88e8'); fxSlashX(t.x, t.y, t.z + 52, 92, '#e8f8ff'); }); }); } };
}
const gbStepMode = p => !!(p && p._gbStepT && game.t - p._gbStepT < 0.1);
defSkill('gb_step', { name: '鬼步', cls: 'sword', job: 'ghostblade', lvReq: 15, mp: 15, cd: 6, type: 'phys', col: '#6aa0e0',
  desc: '进入鬼步的准备姿势（霸体，最多 3 秒）：按 X 或 Z 以肉眼看不见的速度向前闪过，对路径上的敌人造成 3 段伤害；按剑术技能（鬼连击、鬼连牙、魂破斩、冥灵断魂斩）则换成该技能的收尾，技能的全部伤害打在路径上的所有敌人身上。按跳跃键取消。',
  pow: lv => skillDmg(3.0, 0.3, lv), ai: { kind: 'gap', r: [60, 310], dy: 40 },
  act: (lv) => ({ name: 'gb_step', clip: 'hakuu', dur: 3, superArmor: true, noCounter: true,
    update: e => { e.vx = 0; e.vy = 0; if (Math.random() < 0.15) fxCharge(e, GB_COL); if (e.actT >= 2.95 && !e.act.fired) gbPlainStep(e, lv); },
    onInput: (e, I) => {
      if (e.actT < 0.02) return false;
      const bar = barOf(e);
      for (let i = 0; i < bar.length; i++) if (bar[i] && GB_SWORD.has(bar[i]) && I.buffered('s' + i)) { I.consume('s' + i); e._gbStepT = game.t; if (castSkill(e, bar[i], false, 's' + i)) return true; }
      if (I.buffered('cmd')) { const C = CLASSES.sword;
        for (const [seq, sid, key] of C.cmds) if (GB_SWORD.has(sid) && !key && seq && cmdMatch(I, seq, e.face, e, 'cmd') && lvOf(e, sid) > 0) { I.consume('cmd'); e._gbStepT = game.t; if (castSkill(e, sid, true, 'cmd')) return true; } }
      if (e.actT < 0.06) return false;
      if (I.buffered('jump')) { I.consume('jump'); e.endAct(); return true; }
      if (I.buffered('attack') || I.buffered('cmd')) { I.consume('attack'); I.consume('cmd'); gbPlainStep(e, lv); return true; }
      return false;
    } }) });
function gbPlainStep(e, lv) {
  e.act.fired = true; const [x0, x1] = gbDash(e, gbStepLen());
  for (let i = 0; i < 3; i++) game.after(0.05 + i * 0.06, () => { if (e.dead) return; gbPath(e, x0, x1, t => applyHit(e, t, { dmg: skillDmg(1.0, 0.1, lv), sure: true, stun: 0.4, knock: i === 2 ? 120 : 10, hs: 0.05, col: i === 2 ? '#e8f8ff' : GB_COL }, { proj: true })); if (i === 2) sfx.hit('crit', false); });
  e.doAct({ name: 'gb_step_end', clip: 'rk2', dur: 0.35, noCounter: true, skill: 'gb_step', cancelable: true, cancelFrom: 0.18 });
}

/* ---- 幻鬼步：幻鬼分离在场时，瞬移到幻鬼的位置（移动中无敌，到达后再无敌 0.5 秒）。每只召出的幻鬼只能用一次 ---- */
defSkill('gb_retrace', { name: '幻鬼步', cls: 'sword', job: 'ghostblade', lvReq: 16, mp: 5, cd: 0, type: 'phys', buff: true, noForce: false, col: '#9fc8ff',
  desc: '幻鬼分离在场时，瞬间移动到幻鬼所在的位置（能穿过敌人和障碍），移动中无敌，到达后再无敌 0.5 秒。每一次召出幻鬼只能用一次；施放共鸣技能会重新获得一次机会。', ai: { kind: 'escape' },
  req: p => { const s = gbPhantom(p); return s && s.retraceOk ? true : '幻鬼不在场'; },
  act: () => ({ name: 'gb_retrace', clip: 'dash', dur: 0.2, noCounter: true, invul: !game.pvp && [0, 0.2], cancelable: true, cancelFrom: 0.08,
    onStart: e => { const s = gbPhantom(e); if (!s) return; s.retraceOk = false; fxAfterimage(e, GB_COL); fxStreak({ x: e.x, y: e.y, z: e.z + 58, face: Math.sign(s.x - e.x) || e.face, len: Math.abs(s.x - e.x) + 30, w: 12, col: '#3a88e8', dur: 0.2 });
      e.x = s.x; e.y = s.y; e.face = s.face; if (!game.pvp) e.invul = Math.max(e.invul, 0.7); else if (!e.ghost) e.cool.gb_retrace = 20 * (e.cdMul || 1); sfx.swing(true);   // 决斗：冷却 20 秒、到达后没有无敌（韩服 S7）
      } }) });

/* ---- 剑术 ---- */
defSkill('gb_chain', { name: '鬼连击', cls: 'sword', job: 'ghostblade', lvReq: 15, mp: 20, cd: 5, type: 'phys', col: '#7ab8ff',
  desc: '快速向前连斩 3 次。学了鬼连击：极，最后召出第二把蓝色灵魂刀追加一记强力上挑，把敌人挑上空中。【剑术】可以接在鬼步后面。', pow: lv => skillDmg(3.3, 0.33, lv), ai: { kind: 'gap', r: [0, 180], dy: 30 },
  act: (lv, p) => {
    if (gbStepMode(p)) return gbStepFinish(lv, p, { id: 'gb_chain', pow: l => skillDmg(3.3, 0.33, l) * (gbLv(p, 'gb_chainex') ? 1.8 : 1), clip: 'rk3' });
    const ex = gbLv(p, 'gb_chainex') > 0, T = ex ? 0.95 : 0.6;
    return { name: 'gb_chain', clip: 'rk1', dur: T, noCounter: true,
      events: [0, 1, 2].map(i => evAt(0.02 + i * 0.14, e => { e.play(['rk1', 'rk2', 'rk1'][i], true); e.vx = e.face * 380; sfx.swing(true); fxSlashOn(e, { col: '#e8f8ff', a0: i % 2 ? 0.8 : -2.4, a1: i % 2 ? -2.4 : 0.8, r: 82, w: 16, off: [10, 56] });
        game.after(0.05, () => { if (e.dead) return; e.vx = 0; instantHit(e, { box: [-10, 104, 36, 10, 110], dmg: skillDmg(1.1, 0.11, lv), stun: 0.4, knock: i === 2 ? 150 : 40, hs: 0.05, col: '#e8f8ff' }); }); })).concat(ex ? [0, 1, 2].map(i => evAt(0.5 + i * 0.13, e => {   // 鬼连击：极 —— 第二把灵魂刀的 3 段交叉上斩（官方 x3）
        e.play(i % 2 ? 'rk1' : 'rk3', true); sfx.swing(true); fxSlashOn(e, { col: '#3a88e8', a0: i % 2 ? 2.0 : 1.4, a1: i % 2 ? -1.4 : -2.0, r: 100, w: 22, off: [10, 50], heavy: i === 2 }); fxSlashOn(e, { col: '#e8f8ff', a0: i % 2 ? 1.1 : 1.7, a1: i % 2 ? -1.7 : -1.1, r: 80, w: 14, off: [16, 46] });
        instantHit(e, { box: [-10, 116, 40, 0, 160], dmg: skillDmg(0.9, 0.09, lv), stun: 0.4, launch: i === 2 ? 460 : 0, airLift: i === 2 ? 300 : 0, knock: i === 2 ? 20 : 5, hs: 0.07, shake: i === 2 ? 4 : 0, big: i === 2 ? 1.5 : 1, col: '#3a88e8' }); })) : []) };
  } });
defSkill('gb_fang', { name: '鬼连牙', cls: 'sword', job: 'ghostblade', lvReq: 17, mp: 30, cd: 8, type: 'phys', col: '#6aa0ff',
  desc: '聚魂强力突刺：硬直很大，把前方的敌人拉到剑尖前（能推动霸体的敌人，浮空和倒地的敌人会被强制拉起）。【剑术】接在鬼步后面时变为大范围拉怪。', pow: lv => skillDmg(4.0, 0.4, lv), ai: { kind: 'poke', r: [0, 240], dy: 34 },
  act: (lv, p) => {
    if (gbStepMode(p)) return gbStepFinish(lv, p, { id: 'gb_fang', pow: l => skillDmg(4.0, 0.4, l), clip: 'dash', hit: { stun: 0.8, knock: 0 }, shake: 4 });
    return { name: 'gb_fang', clip: 'dash', dur: 0.62, noCounter: true, move: [[0.08, 0.16, 300]],
      events: [evAt(0.04, e => sfx.charge()), evAt(0.14, e => { sfx.iai(); fxStreak({ x: e.x, y: e.y, z: e.z + 60, face: e.face, len: 260, w: 20, col: '#e8f8ff', dur: 0.25 });
        const tipX = e.x + e.face * 90;
        for (const t of ents) if (hittable(e, t) && (t.x - e.x) * e.face > -10 && Math.abs(t.x - e.x) < 260 && Math.abs(t.y - e.y) < 44) {
          if (!t.boss) { t.x = tipX + e.face * 10; t.y = lerp(t.y, e.y, 0.5); }
          if (t.st === 'down' || t.st === 'air') { t.setState('hit'); t.z = 0; t.vz = 0; }
          applyHit(e, t, { dmg: skillDmg(4.0, 0.4, lv), stun: 1.2, knock: 10, hs: 0.13, big: 1.5, sure: true, throwHit: true, downHit: true, col: '#e8f8ff' }, { proj: false }); } })] };
  } });
defSkill('gb_break', { name: '魂破斩', cls: 'sword', job: 'ghostblade', lvReq: 19, mp: 40, cd: 12, type: 'phys', col: '#5a90e8',
  desc: '聚集灵魂之力，大力向下劈斩，把前方的敌人震飞。【剑术】可以接在鬼步后面。', pow: lv => skillDmg(6.0, 0.6, lv), ai: { kind: 'burst', r: [0, 190], dy: 34 },
  act: (lv, p) => {
    if (gbStepMode(p)) return gbStepFinish(lv, p, { id: 'gb_break', pow: l => skillDmg(6.0, 0.6, l), clip: 'a3slam', hit: { launch: 460, knock: 120 }, shake: 8 });
    return { name: 'gb_break', clip: 'a3slam', dur: 0.8, superArmor: [0, 0.5], noCounter: true, move: [[0.04, 0.14, 120]],
      events: [evAt(0.06, e => { sfx.charge(); fxCharge(e, GB_COL, 3); }), evAt(0.34, e => { const x = e.x + e.face * 90; cam.shake = Math.max(cam.shake, 9); sfx.boom(1);
        fxSlashOn(e, { col: '#e8f8ff', a0: -2.8, a1: 1.2, r: 106, w: 28, off: [10, 56], heavy: true }); fxShock(x, e.y, 215, '#3a88e8'); fxBurst(x, e.y, 30, 235, '#e8f8ff');
        blast(e, x, e.y, 135, { dmg: skillDmg(6.0, 0.6, lv), launch: 480, knock: 160, hs: 0.14, big: 1.8, col: '#e8f8ff', downHit: true }, { zMax: 160 }); })] };
  } });
defSkill('gb_behead', { name: '冥灵断魂斩', cls: 'sword', job: 'ghostblade', lvReq: 20, mp: 60, cd: 45, type: 'phys', col: '#4a70d8',
  desc: '灵魂刀聚魂，先推开贴身的敌人，随后大幅度横斩：横向距离极长、纵深很窄，前摇较长。【剑术】接在鬼步后面时瞬间出手。', pow: lv => skillDmg(10.0, 1.0, lv), ai: { kind: 'burst', r: [0, 480], dy: 26 },
  act: (lv, p) => {
    if (gbStepMode(p)) return gbStepFinish(lv, p, { id: 'gb_behead', pow: l => skillDmg(10.0, 1.0, l), clip: 'iaiSpin', dur: 0.6, hit: { knock: 200, down: true, downHit: true }, shake: 10 });
    return { name: 'gb_behead', clip: 'iai', dur: 1.2, superArmor: true, noCounter: true,
      events: [evAt(0.1, e => { sfx.charge(); blast(e, e.x + e.face * 20, e.y, 90, { dmg: skillDmg(0.8, 0.08, lv), knock: 260, stun: 0.5, hs: 0.04 }, { zMax: 120 }); fxShock(e.x + e.face * 20, e.y, 105, '#3a88e8'); }),
        evAt(0.7, e => { cam.flash = 0.14; cam.flashCol = '#e8f8ff'; cam.shake = Math.max(cam.shake, 10); sfx.iai(); sfx.boom(0.9);
          fxBeam(e.x, e.y, e.z + 60, 520, e.face, { col: '#e8f8ff', w: 42, dur: 0.36 }); fxSlashOn(e, { col: '#3a88e8', a0: -2.9, a1: 0.4, r: 158, w: 32, off: [0, 56], squash: 0.3, dur: 0.32 }); fxSlashOn(e, { col: '#e8f8ff', a0: -2.9, a1: 0.4, r: 142, w: 18, off: [0, 58], squash: 0.28, dur: 0.28 });
          instantHit(e, { box: [0, 520, 30, 0, 130], dmg: skillDmg(9.2, 0.92, lv), knock: 200, down: true, hs: 0.16, big: 1.9, col: '#e8f8ff', downHit: true }); })] };
  } });

/* ---- 幻鬼技能：剑术技能（和三段刃）施放中按下 = 无动作叠加；平时本体挥一下剑、幻鬼现身出招。上一个幻鬼技能没演完时放不出来 ---- */
function gbGhostSkill(id, o) {
  defSkill(id, { ...o, cls: 'sword', job: 'ghostblade', type: 'phys',
    req: p => gbPhantomBusy(p) ? '幻鬼还在出招' : (p.st === 'act' && p.act && p.act.skill && !p.act.basic && !gbInSword(p)) ? '施放中' : true,
    act: lv => ({ name: id, clip: 'rk1', dur: 0.3, noCounter: true }),   // 只给 AI 选技能用；实际施放走 instant
    instant: (lv, p, extra) => {
      const go = () => o.phantom(lv, p);
      if (gbInSword(p)) { go(); return; }
      p.doAct({ name: id, clip: 'rk1', dur: 0.32, noCounter: true, events: [evAt(0.06, e => { sfx.swing(false); fxSlashOn(e, { col: GB_COL, a0: -2.2, a1: 0.8, r: 52, w: 12, off: [10, 56] }); go(); })] }, extra);
    } });
}
gbGhostSkill('gb_issen', { name: '幻鬼：一闪', lvReq: 16, mp: 20, cd: 6, col: '#8ac8ff',
  desc: '本体挥剑，幻鬼向前突进约 450 像素斩穿路径上的敌人，之后停留约 1 秒（可以接幻鬼步快速横穿房间）。', pow: lv => skillDmg(3.0, 0.3, lv), ai: { kind: 'gap', r: [0, 300], dy: 26 },
  phantom: (lv, p) => gbPhantomDo(p, lv, { name: 'pIssen', clip: 'pDash', dur: 0.45, noCounter: true, move: [[0.02, 0.2, 2200]],
    hits: [HB(0.02, 0.22, [-30, 78, 36, 10, 110], skillDmg(3.0, 0.3, lv), { stun: 0.6, knock: 60, hs: 0.05, col: GB_COL })],
    events: [evAt(0.01, s => { fxStreak({ x: s.x, y: s.y, z: s.z + 58, face: s.face, len: 450, w: 16, col: GB_COL, dur: 0.3 }); sfx.iai(); })] }, { x: p.x, y: p.y }) });
gbGhostSkill('gb_rend', { name: '幻鬼：连击', lvReq: 17, mp: 25, cd: 8, col: '#7ab8ff',
  desc: '幻鬼在身前现身，原地快速连斩 4 次，最后一击把敌人挑上空中。', pow: lv => skillDmg(4.0, 0.4, lv), ai: { kind: 'launch', r: [0, 150], dy: 30 },
  phantom: (lv, p) => { const sc = gbLv(p, 'gb_scorn') > 0, R = sc ? 1.15 : 1, T = sc ? 1 / 1.15 : 1;   // 睥睨万物：范围 +15%、速度 +15%、追加一段收尾斩
    const hits = [HB(0.02 * T, 0.36 * T, [-10, 100 * R, 36 * R, 10, 120], skillDmg(0.93, 0.093, lv), { rep: 0.12 * T, max: 3, stun: 0.4, knock: 10, hs: 0.04, col: GB_COL }),
      HB(0.44 * T, 0.52 * T, [-10, 106 * R, 38 * R, 0, 140], skillDmg(1.2, 0.12, lv), { launch: 460, knock: 40, hs: 0.08, col: GB_COL })];
    const ts = [0.02, 0.14, 0.26, 0.44].map(t => t * T);
    if (sc) { hits.push(HB(0.6 * T, 0.68 * T, [-10, 112 * R, 40 * R, 0, 150], skillDmg(1.2, 0.12, lv), { launch: 300, knock: 80, hs: 0.1, col: '#dff0ff' })); ts.push(0.6 * T); }
    return gbPhantomDo(p, lv, { name: 'pRend', clip: 'pRend', dur: (sc ? 0.8 : 0.62) * T, noCounter: true, hits,
      events: ts.map((t, i) => evAt(t, s => { fxSlash({ x: s.x, y: s.y, z: s.z, face: s.face, col: i > 3 ? '#dff0ff' : GB_COL, a0: i % 2 ? 0.8 : -2.4, a1: i % 2 ? -2.4 : 0.8, r: 78 * R, w: 14, off: [10, 56] }); sfx.swing(i >= 3); })) }, { x: p.x + p.face * 70, y: p.y }); } });
gbGhostSkill('gb_kaiten', { name: '幻鬼：回天', lvReq: 19, mp: 45, cd: 20, col: '#5aa0f0',
  desc: '幻鬼边前进边旋转，大幅斩击 2 次，纵深范围很大。', pow: lv => skillDmg(6.0, 0.6, lv), ai: { kind: 'aoe', r: [0, 300], dy: 80 },
  phantom: (lv, p) => gbPhantomDo(p, lv, { name: 'pKaiten', clip: 'pSpin', dur: 0.9, noCounter: true, move: [[0, 0.8, 300]],
    hits: [HB(0.05, 0.4, [-90, 120, 80, 0, 130], skillDmg(3.0, 0.3, lv), { stun: 0.7, knock: 30, hs: 0.07, col: GB_COL }), HB(0.43, 0.8, [-90, 120, 80, 0, 150], skillDmg(3.0, 0.3, lv), { launch: 300, knock: 80, hs: 0.08, col: GB_COL })],
    events: [0.05, 0.43].map(t => evAt(t, s => { fxSlash({ x: s.x, y: s.y, z: s.z, face: s.face, col: GB_COL, a0: -3.1, a1: 3.1, r: 126, w: 22, off: [0, 50], squash: 0.5, dur: 0.3 }); sfx.swing(true); })) }, { x: p.x + p.face * 40, y: p.y }) });

/* ---- 共鸣技能：本体 + 幻鬼一起出手（同一目标只结算一次）；幻鬼已分离时在它自己的位置同步出招；重新获得一次幻鬼步 ---- */
defSkill('gb_riko', { name: '共鸣：离魂一闪', cls: 'sword', job: 'ghostblade', lvReq: 18, mp: 40, cd: 12, type: 'phys', col: '#9ad8ff',
  desc: '幻鬼向前突进约 400 像素斩击，随后与本体交叉互斩，两者交换横向位置，夹在中间的敌人受到伤害。幻鬼已经分离在场时，立刻与它交叉斩（距离不限）。【共鸣】', pow: lv => skillDmg(6.0, 0.6, lv), ai: { kind: 'gap', r: [0, 400], dy: 30 },
  act: (lv) => ({ name: 'gb_riko', clip: 'hakuu', dur: 0.8, superArmor: true, noCounter: true,
    onStart: e => { const G = hitGroup(); e.act.hitGroup = G; let s = gbPhantom(e);
      const cross = (s) => { const px = e.x, sx0 = s.x; fxStreak({ x: px, y: e.y, z: e.z + 58, face: Math.sign(sx0 - px) || e.face, len: Math.abs(sx0 - px), w: 18, col: GB_COL, dur: 0.3 }); sfx.iai(); cam.shake = Math.max(cam.shake, 6);
        const lo = Math.min(px, sx0), hi = Math.max(px, sx0); for (const t of ents) if (hittable(e, t) && t.x >= lo - 30 && t.x <= hi + 30 && Math.abs(t.y - e.y) < 60) { const l = G.last.get(t.id); if (l !== undefined) continue; G.last.set(t.id, game.t); applyHit(e, t, { dmg: skillDmg(6.0, 0.6, lv), sure: true, stun: 0.8, knock: 80, launch: 260, hs: 0.1, big: 1.5, col: '#bfe8ff' }, { proj: true }); fxSlashX(t.x, t.y, t.z + 50, 120, GB_COL); }
        e.x = sx0; s.warp(px, s.y); s.face = -s.face; e.face = -Math.sign(px - sx0) || e.face; s.retraceOk = true; e.invul = Math.max(e.invul, 0.3); };
      if (s) { s.face = Math.sign(e.x - s.x) || -e.face; summonAct(s, { name: 'pCross', clip: 'pCross', dur: 0.5 }); cross(s); return; }
      s = gbPhantomDo(e, lv, { name: 'pRikoDash', clip: 'pDash', dur: 0.4, move: [[0, 0.2, 2000]], hitGroup: G, hits: [HB(0.02, 0.22, [-30, 78, 36, 10, 110], skillDmg(1.5, 0.15, lv), { stun: 0.5, knock: 20, hs: 0.04 })] }, { x: e.x, y: e.y });
      if (s) game.after(0.3, () => { if (!e.dead && !s.gone && !(game.pvp && ['hit', 'air', 'down', 'getup', 'held'].includes(e.st))) cross(s); }); } }) });   // 决斗没有霸体：起手被打断就不再瞬移过去补那一斩
defSkill('gb_ghostslash', { name: '共鸣：鬼灵斩', cls: 'sword', job: 'ghostblade', lvReq: 19, mp: 50, cd: 15, type: 'phys', col: '#6ab0ff',
  desc: '与幻鬼一起拔刀，大范围斩击（全程霸体）。幻鬼已经分离在场时，它在自己的位置面向本体同步出斩，范围随之扩大。同一个敌人只结算一次。【共鸣】', pow: lv => skillDmg(7.5, 0.75, lv), ai: { kind: 'burst', r: [0, 270], dy: 50 },
  act: (lv) => ({ name: 'gb_ghostslash', clip: 'iai', dur: 0.95, superArmor: true, noCounter: true,
    onStart: e => { const G = e.act.hitGroup = hitGroup(); let s = gbPhantom(e); const sep = !!s;
      const pact = { name: 'pIai', clip: 'pIai', dur: 0.7, noCounter: true, hitGroup: G, hits: [HB(0.36, 0.44, [-60, 260, 48, 0, 140], skillDmg(7.5, 0.75, lv), { knock: 180, stun: 0.8, hs: 0.1, big: 1.6, col: GB_COL, down: true })],
        events: [evAt(0.36, s2 => { fxSlash({ x: s2.x, y: s2.y, z: s2.z, face: s2.face, col: GB_COL, a0: -3.0, a1: 1.0, r: 150, w: 28, off: [0, 56], squash: 0.5, dur: 0.3 }); })] };
      if (sep) { s.face = Math.sign(e.x - s.x) || -e.face; summonAct(s, pact); s.lifeT = 0; s.life = 1.8; s.retraceOk = true; }
      else gbPhantomDo(e, lv, pact, { x: e.x - e.face * 30, y: e.y + 6 }); },
    hits: [HB(0.4, 0.48, [-60, 260, 48, 0, 140], skillDmg(7.5, 0.75, lv), { knock: 180, stun: 0.8, hs: 0.1, big: 1.6, col: '#bfe8ff', down: true })],
    events: [evAt(0.02, e => sfx.charge()), evAt(0.4, e => { cam.flash = 0.1; cam.flashCol = '#dff0ff'; cam.shake = Math.max(cam.shake, 7); sfx.iai(); fxSlashOn(e, { col: '#bfe8ff', a0: -3.0, a1: 1.0, r: 150, w: 28, off: [0, 56], squash: 0.5, dur: 0.3 }); })] }) });

/* ---- 一觉：冥夜鬼天杀。施放时无敌；画面变暗，幻鬼在前方现身，两人大幅交叉斩 4 次（双方都双持）---- */
defSkill('gb_awaken', { name: '冥夜鬼天杀', cls: 'sword', job: 'ghostblade', lvReq: 21, maxLv: 3, mp: 150, cd: 135, pvp: 0.45, type: 'phys', awaken: true, col: '#3a6ad8',
  desc: '【觉醒】夜刀神摆出架势，四周陷入黑暗，幻鬼在前方现身，两人以双刀大幅交叉斩击 4 次，把范围内的敌人斩裂。施放中无敌。', pow: lv => skillDmg(22, 6, lv), ai: { kind: 'awaken', r: [0, 400], dy: 90 },
  act: (lv) => ({ name: 'gb_awaken', clip: 'hakuu', dur: 2.3, superArmor: true, noCounter: true, invul: [0, 2.3],
    onStart: e => { game.cutin = { t: 0, dur: 1.0, name: '冥夜鬼天杀', who: cutinWho(e) }; game.timeStop = 0.9; sfx.awaken(); const a = e.act; a.cx = e.x + e.face * 170; a.cy = e.y; a.G = hitGroup(0.2);
      gbPhantomDo(e, lv, { name: 'pAwk', clip: 'pSeal', dur: 1.4 }, { x: e.x + e.face * 340, y: e.y, face: -e.face, linger: 0.2 }); },
    events: [0, 1, 2, 3].map(i => evAt(0.95 + i * 0.28, e => { const a = e.act, s = gbPhantom(e);
      e.play(['dual1', 'dual3', 'dual2', 'dual4'][i], true); if (s) s.play(i % 2 ? 'pCross' : 'pDash', true);
      cam.shake = Math.max(cam.shake, i === 3 ? 13 : 6 + i); sfx.iai(); cam.flash = i === 3 ? 0.16 : 0.08; cam.flashCol = '#e8f8ff';
      fxSlashX(a.cx + rnd(-80, 80), a.cy + rnd(-20, 20), 70, 255 + i * 32, '#3a88e8'); fxSlashX(a.cx + rnd(-60, 60), a.cy + rnd(-16, 16), 72, 220 + i * 28, '#e8f8ff');
      blast(e, a.cx, a.cy, 270, { dmg: skillDmg(i === 3 ? 10 : 4, i === 3 ? 3 : 1, lv), stun: 0.8, knock: i === 3 ? 200 : 10, launch: i === 3 ? 480 : 0, hs: i === 3 ? 0.16 : 0.1, big: i === 3 ? 2.1 : 1.8, sure: true, downHit: true, col: i % 2 ? '#e8f8ff' : '#3a88e8' }, { zMax: 260 }); }))
      .concat([evAt(0.9, e => { const a = e.act; fxShock(a.cx, a.cy, 360, GB_DEEP); })]) }) });

/* ---- 剑影形态的鬼斩（无属性）和三段刃（更快更远，施放中可以叠加幻鬼技能）---- */
{
  const G = SKILLS.ghost, act0 = G.act;
  G.act = (lv, p) => { const a = act0(lv, p); if (p && gbJob(p) && gbLv(p, 'gb_ghostman')) { const s0 = a.onStart; a.onStart = e => { e.act.elem = null; if (s0) s0(e); }; } return a; };
  const Tr = SKILLS.triple, t0 = Tr.act;
  Tr.act = (lv, p) => { const a = t0(lv, p); if (p && gbJob(p) && gbLv(p, 'gb_ghostman')) { a.move = [[0, 0.16, 860]]; a.dur = 0.3; } return a; };
}

/* =====================================================================
   剑影 P1（官方 48–100 级 → 本作 21–30 级）：鬼夜、幻鬼：奈落、共鸣：聚渊、鬼咲（二觉被动）、幻鬼：大回天、裂魂乱舞、
   鬼隐·夜奈落（二觉）、睥睨万物、无式·极影剑、灭魂极影剑·止煞（三觉）
   ===================================================================== */
defSkill('gb_yaksha', { name: '鬼夜', cls: 'sword', job: 'ghostblade', lvReq: 21, mp: 0, cd: 0, type: 'phys', passive: true, col: '#4a6ab0',
  desc: '【被动 · 一觉】被称为夜刀神的冷酷剑意：攻击力和物理暴击率提高。', infoExtra: lv => [['攻击力', '+' + pct(0.04 + 0.008 * lv)], ['物理暴击率', '+' + pct(0.02 + 0.003 * lv)]] });
defSkill('gb_bloom', { name: '鬼咲', cls: 'sword', job: 'ghostblade', lvReq: 26, maxLv: 1, mp: 0, cd: 0, type: 'phys', passive: true, col: '#6a8ae0',
  desc: '【被动 · 二觉】恶鬼现身：攻击力提高；三段刃、鬼步冷却减少 1 秒；普攻、跑攻、后跳中也能无动作叠加幻鬼技能；站立被击时也能施放幻鬼技能和幻鬼步。' });
defSkill('gb_scorn', { name: '睥睨万物', cls: 'sword', job: 'ghostblade', lvReq: 29, mp: 0, cd: 0, type: 'phys', passive: true, col: '#8ab0ff',
  desc: '【被动 · 三觉】恶鬼无双：技能攻击力提高；浮空被击或倒地时也能用幻鬼步（另有 7 秒冷却）；幻鬼：连击的范围和速度提高 15%，并追加一段收尾斩。', infoExtra: lv => [['技能攻击力', '+' + pct(0.06 + 0.012 * lv)]] });

/* ---- 幻鬼：奈落：幻鬼出现在 800 像素内最强敌人的头顶，向下劈砸（单段） ---- */
gbGhostSkill('gb_naraku', { name: '幻鬼：奈落', lvReq: 23, mp: 60, cd: 20, col: '#5a80e0',
  desc: '幻鬼出现在 800 像素内最强的敌人头顶，向下劈砸（单段高伤害）。之后可以用幻鬼步追过去。', pow: lv => skillDmg(12, 1.2, lv), ai: { kind: 'burst', r: [0, 600], dy: 90 },
  phantom: (lv, p) => { const val = t => (t.boss ? 2e12 : t.elite ? 1e12 : 0) + t.hp, L = ents.filter(t => hittable(p, t) && Math.abs(t.x - p.x) < 800), t = L.sort((a, b) => val(b) - val(a))[0];
    const x = t ? t.x - p.face * 20 : p.x + p.face * 200, y = t ? t.y : p.y;
    const s = gbPhantomDo(p, lv, { name: 'pNaraku', clip: 'pDive', dur: 0.6, noCounter: true,
      events: [evAt(0.22, s2 => { s2.z = 0; cam.shake = Math.max(cam.shake, 8); sfx.boom(1); fxShock(s2.x, s2.y, 200, GB_COL); fxSpr('swordrain', s2.x, s2.y, 0, { h: 260, dur: 0.4, ay: 1, col: GB_COL });
        for (const e of ents) if (hittable(p, e) && Math.abs(e.x - s2.x) < 130 && Math.abs(e.y - s2.y) < 62) applyHit(p, e, { dmg: skillDmg(12, 1.2, lv), down: true, knock: 60, hs: 0.14, big: 1.8, sure: true, col: '#bfe8ff', downHit: true }, { proj: true }); })] }, { x, y });
    if (s) { s.z = 220; s.vz = -900; } } });

/* ---- 共鸣：聚渊：幻鬼向前冲斩，贴封印符把敌人定住后消失 → 本体掷出灵魂刀吸取鬼气把敌人吸拢 → 和幻鬼一起收尾；控制成功时直到最后都无敌 ---- */
defSkill('gb_abyss', { name: '共鸣：聚渊', cls: 'sword', job: 'ghostblade', lvReq: 25, mp: 80, cd: 50, type: 'phys', col: '#4a7ad8',
  desc: '幻鬼向前冲斩，贴上封印符把敌人定住后消失；本体掷出灵魂刀，吸取鬼气把敌人吸拢，最后和幻鬼一起收尾斩。控制成功时直到最后一斩都无敌。【共鸣】', pow: lv => skillDmg(18, 1.8, lv), ai: { kind: 'aoe', r: [0, 420], dy: 70 },
  act: (lv) => ({ name: 'gb_abyss', clip: 'asOrb', dur: 1.9, superArmor: true, noCounter: true,
    onStart: e => { const a = e.act; a.G = hitGroup(0.15); a.vic = [];
      const s = gbPhantomDo(e, lv, { name: 'pSeal', clip: 'pDash', dur: 0.5, move: [[0, 0.2, 1800]], hitGroup: a.G,
        hits: [HB(0.02, 0.22, [-30, 60, 40, 10, 120], skillDmg(3, 0.3, lv), { stun: 0.6, knock: 0, hs: 0.05, col: GB_COL, onHit: (x, t) => { addStatus(t, 'root', 1.8, { src: e }); if (a.vic) a.vic.push(t); } })] }, { x: e.x, y: e.y }); },
    events: [evAt(0.55, e => { const a = e.act; if (a.vic.length) e.invul = Math.max(e.invul, 1.4); e.play('asOrb', true); sfx.swing(true);
        const cx = a.vic.length ? a.vic.reduce((s, t) => s + t.x, 0) / a.vic.length : e.x + e.face * 220, cy = a.vic.length ? a.vic[0].y : e.y; a.cx = cx; a.cy = cy;
        fxStreak({ x: e.x, y: e.y, z: e.z + 60, face: Math.sign(cx - e.x) || e.face, len: Math.abs(cx - e.x), w: 10, col: '#6ab0ff', dur: 0.2 });
        addFx({ x: cx, y: cy, z: 60, dur: 0.9, draw(c) { drawSpr(c, fxTint('vortex', '#4a8aff'), sx(cx), sy(cy, 60), 220, 0, { rot: this.t * 10, alpha: 0.8 }); } }); }),
      evAt(0.6, e => { const a = e.act; for (let i = 0; i < 8; i++) game.after(i * 0.08, () => { for (const t of ents) if (hittable(e, t) && !t.boss && Math.hypot(t.x - a.cx, (t.y - a.cy) * 1.5) < 290) { t.x = lerp(t.x, a.cx, 0.3); t.y = lerp(t.y, a.cy, 0.3);
        if (i % 2 === 0) applyHit(e, t, { dmg: skillDmg(0.8, 0.08, lv), stun: 0.5, knock: 0, hs: 0.02, sure: true, col: '#8fc8ff' }, { proj: true }); } }); }),
      evAt(1.3, e => { const a = e.act; const s = gbPhantom(e); if (s) { s.warp(a.cx - e.face * 60, a.cy); s.face = e.face; summonAct(s, { name: 'pCrossF', clip: 'pCross', dur: 0.4 }); }
        e.x = a.cx + e.face * 60 * -1 - e.face * 40; e.play('iaiSpin', true); cam.flash = 0.2; cam.flashCol = '#dff0ff'; cam.shake = 12; sfx.iai(); sfx.boom(1.2);
        fxSlashX(a.cx, a.cy, 60, 320, '#bfe8ff'); fxShock(a.cx, a.cy, 280, GB_COL); blast(e, a.cx, a.cy, 240, { dmg: skillDmg(12, 1.2, lv), launch: 460, knock: 120, hs: 0.16, big: 2, sure: true, downHit: true, col: '#dff0ff' }, { zMax: 280 }); })] }) });

/* ---- 幻鬼：大回天：幻鬼高速旋转前进，多段攻击，把命中的敌人拉到同一条横线上 ---- */
gbGhostSkill('gb_shinpu', { name: '幻鬼：大回天', lvReq: 26, mp: 80, cd: 40, col: '#6aa8ff',
  desc: '幻鬼高速旋转着向前推进，多段攻击，把命中的敌人都拉到同一条横线上（方便后续连段）。', pow: lv => skillDmg(16, 1.6, lv), ai: { kind: 'aoe', r: [0, 420], dy: 80 },
  phantom: (lv, p) => gbPhantomDo(p, lv, { name: 'pShinpu', clip: 'pSpin', dur: 1.1, noCounter: true, move: [[0, 1.0, 400]],
    update: s => { for (const t of ents) if (hittable(p, t) && !t.boss && Math.abs(t.x - s.x) < 120 && Math.abs(t.y - s.y) < 90) { t.y = damp(t.y, s.y, 8, 1 / 60); t.x = damp(t.x, s.x + s.face * 30, 4, 1 / 60); } },
    hits: [HB(0.05, 1.0, [-100, 120, 84, 0, 140], skillDmg(5.1, 0.51, lv), { rep: 0.3, max: 3, stun: 0.5, knock: 20, hs: 0.05, col: GB_COL })],
    events: Array.from({ length: 7 }, (_, i) => evAt(0.05 + i * 0.14, s => { fxSlash({ x: s.x, y: s.y, z: s.z, face: s.face, col: GB_COL, a0: -3.1, a1: 3.1, r: 128, w: 22, off: [0, 50], squash: 0.5, dur: 0.2 }); if (i % 2 === 0) sfx.swing(true); })) }, { x: p.x + p.face * 30, y: p.y }) });

/* ---- 裂魂乱舞：连斩 3 次 → 与灵魂刀合体大回旋 1 次 → 终结（共 5 段）；按住 ← 原地施放；接在鬼步后面瞬间出手 ---- */
defSkill('gb_dance', { name: '裂魂乱舞', cls: 'sword', job: 'ghostblade', lvReq: 26, mp: 100, cd: 45, type: 'phys', col: '#4a90ff',
  desc: '连续斩击 3 次，随后与灵魂刀合体大回旋一圈，最后一记终结斩（共 5 段）。按住 ← 原地施放。【剑术】接在鬼步后面时瞬间出手。', pow: lv => skillDmg(20, 2, lv), ai: { kind: 'burst', r: [0, 220], dy: 50 },
  act: (lv, p) => {
    if (gbStepMode(p)) return gbStepFinish(lv, p, { id: 'gb_dance', pow: l => skillDmg(20, 2, l), clip: 'iaiSpin', dur: 0.6, hit: { launch: 380, knock: 120 }, shake: 12 });
    const still = p && p.pad.dx() * p.face < 0;
    return { name: 'gb_dance', clip: 'rk1', dur: 1.9, superArmor: true, noCounter: true,
      events: [...[0.05, 0.3, 0.55].map((t, i) => evAt(t, e => { e.play(['rk1', 'rk2', 'rk3'][i], true); if (!still) e.vx = e.face * 300; sfx.swing(true); fxSlashOn(e, { col: '#e8f8ff', a0: i % 2 ? 0.8 : -2.4, a1: i % 2 ? -2.4 : 0.8, r: 94, w: 20, off: [10, 56] });
          game.after(0.06, () => { e.vx = 0; instantHit(e, { box: [-10, 124, 40, 0, 130], dmg: skillDmg(2.4, 0.24, lv), stun: 0.6, knock: 30, hs: 0.06, sure: true, col: '#e8f8ff' }); }); })),
        evAt(0.95, e => { e.play('iaiSpin', true); sfx.iai(); fxSlashOn(e, { col: '#3a88e8', a0: -3.1, a1: 3.1, r: 184, w: 36, off: [0, 50], squash: 0.45, dur: 0.36 }); fxSlashOn(e, { col: '#e8f8ff', a0: 3.1, a1: -3.1, r: 144, w: 20, off: [0, 60], squash: 0.4, dur: 0.3 });
          instantHit(e, { box: [-170, 190, 70, 0, 150], dmg: skillDmg(7.2, 0.72, lv), stun: 0.7, knock: 20, hs: 0.11, sure: true, col: '#3a88e8' }); }),
        evAt(1.5, e => { e.play('rk4', true); cam.shake = 14; sfx.boom(1.2); sfx.iai(); fxSlashX(e.x + e.face * 90, e.y, 60, 310, '#3a88e8'); fxSlashX(e.x + e.face * 90, e.y, 62, 260, '#e8f8ff');
          instantHit(e, { box: [-20, 190, 54, 0, 160], dmg: skillDmg(6, 0.6, lv), launch: 460, knock: 160, hs: 0.18, big: 2.1, sure: true, downHit: true, col: '#e8f8ff' }); })] };
  } });
GB_SWORD.add('gb_dance');

/* ---- 无式·极影剑：直接施放 = 共鸣形态（本体和幻鬼一起 5 连斩 + 收尾）；普攻 / 剑术中施放 = 幻鬼形态（只有幻鬼出手，瞬发）；鬼步中施放 = 剑术形态（鬼步收尾）---- */
defSkill('gb_mushiki', { name: '无式·极影剑', cls: 'sword', job: 'ghostblade', lvReq: 29, mp: 120, cd: 60, type: 'phys', col: '#8ad0ff',
  desc: '三种形态：直接施放 = 共鸣形态，本体和幻鬼一起 5 连斩再收尾；在普攻或剑术技能中施放 = 幻鬼形态，只有幻鬼出手（不打断当前动作，伤害略低）；在鬼步中施放 = 剑术形态，换成鬼步的收尾瞬间出手。', pow: lv => skillDmg(26, 2.6, lv), ai: { kind: 'burst', r: [0, 250], dy: 60 },
  act: lv => ({ name: 'gb_mushiki', clip: 'rk1', dur: 0.3, noCounter: true }),   // 只给 AI 选技能用；实际施放走 instant
  instant: (lv, p, extra) => {
    if (p.st === 'act' && p.act && p.act.skill === 'gb_step') { p._gbStepT = game.t; p.doAct(gbStepFinish(lv, p, { id: 'gb_mushiki', pow: l => skillDmg(26, 2.6, l), clip: 'iaiSpin', dur: 0.6, hit: { launch: 400, knock: 160 }, shake: 13 }), extra); return; }
    const phantomOnly = p.st === 'act' && p.act && (p.act.basic || gbInSword(p));
    const pact = { name: 'pMushiki', clip: 'pRend', dur: 1.0, noCounter: true, hits: [HB(0.02, 0.6, [-30, 130, 44, 0, 140], skillDmg(3.5, 0.35, lv) * (phantomOnly ? 0.84 : 1), { rep: 0.12, max: 5, stun: 0.5, knock: 10, hs: 0.05, col: '#3a88e8' }),
      HB(0.7, 0.78, [-40, 170, 50, 0, 160], skillDmg(8, 0.8, lv) * (phantomOnly ? 0.84 : 1), { launch: 440, knock: 160, hs: 0.14, big: 1.9, col: '#e8f8ff' })] };
    if (phantomOnly) { gbPhantomDo(p, lv, pact, { x: p.x + p.face * 50, y: p.y }); return; }
    const G = hitGroup(0.11); pact.hitGroup = G; pact.hits = pact.hits.slice(1); gbPhantomDo(p, lv, pact, { x: p.x + p.face * 50, y: p.y + 8 });   // 共鸣形态：5 连斩由本体结算（幻鬼的斩击只做表现），收尾两人合击只算一次
    p.doAct({ name: 'gb_mushiki', clip: 'rk1', dur: 1.1, superArmor: true, noCounter: true, hitGroup: G,
      hits: [HB(0.02, 0.6, [-30, 130, 44, 0, 140], skillDmg(3.5, 0.35, lv), { rep: 0.12, max: 5, stun: 0.5, knock: 10, hs: 0.05, col: '#e8f8ff' }), HB(0.7, 0.78, [-40, 170, 50, 0, 160], skillDmg(8, 0.8, lv), { launch: 440, knock: 160, hs: 0.16, big: 2.0, col: '#e8f8ff' })],
      events: [...[0.02, 0.14, 0.26, 0.38, 0.5].map((t, i) => evAt(t, e => { e.play(i % 2 ? 'rk2' : 'rk1', true); fxSlashOn(e, { col: '#e8f8ff', a0: i % 2 ? 0.8 : -2.4, a1: i % 2 ? -2.4 : 0.8, r: 102, w: 18, off: [10, 56] }); fxSlashOn(e, { col: '#3a88e8', a0: i % 2 ? -2.2 : 0.7, a1: i % 2 ? 0.7 : -2.2, r: 88, w: 14, off: [38, 52] }); sfx.swing(i === 4); })),
        evAt(0.7, e => { e.play('iaiSpin', true); cam.shake = 12; sfx.iai(); fxSlashX(e.x + e.face * 70, e.y, 60, 310, '#3a88e8'); fxSlashX(e.x + e.face * 70, e.y, 62, 265, '#e8f8ff'); })] }, extra);
  } });

/* ---- 鬼隐·夜奈落（二觉）：两人化烟消失、画面变暗；幻鬼在 600 像素内最强的敌人头顶现身下劈，命中的敌人被定住；两次斜斩；最后交叉斩并解除控制。全程无敌 ---- */
defSkill('gb_awaken2', { name: '鬼隐·夜奈落', cls: 'sword', job: 'ghostblade', lvReq: 27, maxLv: 3, mp: 180, cd: 170, pvp: 0.45, type: 'phys', awaken: true, col: '#2a4a9a',
  desc: '【二觉】本体与幻鬼化烟消失，四周陷入黑暗；幻鬼在 600 像素内最强的敌人头顶现身下劈，命中的敌人被定住；随后两人两次斜斩，最后交叉斩并解除控制。全程无敌。', pow: lv => skillDmg(34, 9, lv), ai: { kind: 'awaken', r: [0, 500], dy: 90 },
  act: (lv) => ({ name: 'gb_awaken2', clip: 'hakuu', dur: 3.0, superArmor: true, noCounter: true, invul: [0, 3.0],
    onStart: e => { game.cutin = { t: 0, dur: 1.0, name: '鬼隐·夜奈落', who: cutinWho(e) }; game.timeStop = 0.9; sfx.awaken();
      const val = t => (t.boss ? 2e12 : t.elite ? 1e12 : 0) + t.hp, L = ents.filter(t => hittable(e, t) && Math.abs(t.x - e.x) < 600), T = L.sort((a, b) => val(b) - val(a))[0];
      e.act.cx = T ? T.x : e.x + e.face * 200; e.act.cy = T ? T.y : e.y;
      addFx({ x: e.x, y: -10, z: 0, dur: 3.0, draw(c) { const k = this.t, al = Math.min(1, (k - 0.9) * 3) * Math.min(1, (3 - k) * 3); if (al <= 0) return; c.save(); c.globalAlpha = 0.62 * al; c.fillStyle = '#02030c'; c.fillRect(0, 0, WW, WH); c.restore(); } }); },
    events: [evAt(0.95, e => { const a = e.act; fxSpr('ghost', e.x, e.y, 50, { w: 90, dur: 0.4, col: GB_COL }); const s = gbPhantomDo(e, lv, { name: 'pAwk2', clip: 'pDive', dur: 1.9 }, { x: a.cx, y: a.cy, linger: 0.2 }); if (s) { s.z = 200; s.vz = -1000; } }),
      evAt(1.15, e => { const a = e.act; cam.shake = 11; sfx.boom(1.1); for (const t of ents) if (hittable(e, t) && Math.hypot(t.x - a.cx, (t.y - a.cy) * 1.4) < 230) { addStatus(t, 'root', 1.6, { src: e }); applyHit(e, t, { dmg: skillDmg(8, 2, lv), stun: 1, knock: 0, hs: 0.12, sure: true, col: '#3a88e8' }, { proj: true }); } fxShock(a.cx, a.cy, 250, '#3a88e8'); }),
      ...[1.55, 1.85].map((t, i) => evAt(t, e => { const a = e.act; e.x = a.cx - (i ? 1 : -1) * 90; e.face = i ? 1 : -1; e.play(i ? 'rk2' : 'rk1', true); const s = gbPhantom(e); if (s) s.play('pCross', true);
        cam.shake = 10; sfx.iai(); fxSlashX(a.cx, a.cy, 60, 290, '#3a88e8'); fxSlashX(a.cx, a.cy, 62, 240, '#e8f8ff');
        blast(e, a.cx, a.cy, 230, { dmg: skillDmg(6, 1.6, lv), stun: 1, knock: 0, hs: 0.11, sure: true, col: i ? '#e8f8ff' : '#3a88e8' }, { zMax: 260 }); })),
      evAt(2.35, e => { const a = e.act; e.play('iaiSpin', true); cam.flash = 0.35; cam.flashCol = '#e8f8ff'; cam.shake = 18; sfx.iai(); sfx.boom(1.4); fxSpr('crossx', a.cx, a.cy, 70, { w: 420, dur: 0.6, grow: [0.5, 1.15], col: '#e8f8ff' }); fxShock(a.cx, a.cy, 330, '#3a88e8');
        blast(e, a.cx, a.cy, 270, { dmg: skillDmg(16, 4.5, lv), launch: 520, knock: 200, hs: 0.24, big: 2.5, critBonus: 0.2, sure: true, downHit: true, col: '#e8f8ff' }, { zMax: 320 }); })] }) });

/* ---- 灭魂极影剑·止煞（三觉）：本体用剑割开鬼手的掌心，打开“灵魂世界”；本体与幻鬼高速移动互相比剑，卷入的敌人受多段伤害；两人交汇斩开灵魂世界，大爆发收尾。无敌；与冥夜鬼天杀共享冷却 ---- */
defSkill('gb_awaken3', { name: '灭魂极影剑·止煞', cls: 'sword', job: 'ghostblade', lvReq: 30, maxLv: 3, mp: 250, cd: 135, pvp: 0.45, type: 'phys', awaken: true, col: '#6ab0ff',
  desc: '【三觉】用剑割开鬼手的掌心，打开“灵魂世界”：本体与幻鬼在其中高速移动、互相比剑，被卷入的敌人受到多段伤害；最后两人交汇，斩开灵魂世界和敌人，大爆发收尾。全程无敌。与冥夜鬼天杀共享冷却。',
  pow: lv => skillDmg(48, 12, lv), ai: { kind: 'awaken', r: [0, 400], dy: 90 },
  act: (lv) => ({ name: 'gb_awaken3', clip: 'hakuu', dur: 4.6, superArmor: true, noCounter: true, invul: [0, 4.6],
    onStart: e => { game.cutin = { t: 0, dur: 1.0, name: '灭魂极影剑·止煞', who: cutinWho(e) }; game.timeStop = 0.9; sfx.awaken(); e.cool.gb_awaken = Math.max(e.cool.gb_awaken || 0, e.cool.gb_awaken3 || 0);
      const a = e.act; a.cx = e.x + e.face * 180; a.cy = e.y;
      addFx({ x: a.cx, y: -10, z: 0, dur: 4.6, draw(c) { const k = this.t, al = Math.min(1, (k - 0.9) * 3) * Math.min(1, (4.6 - k) * 3); if (al <= 0) return; c.save(); c.globalAlpha = 0.68 * al; c.fillStyle = '#030818'; c.fillRect(0, 0, WW, WH); c.restore();
        drawSpr(c, fxTint('rune', '#4a8aff'), sx(a.cx), sy(a.cy, 0), 620, 220, { ground: true, rot: k * 0.6, alpha: 0.5 * al }); } });
      gbPhantomDo(e, lv, { name: 'pAwk3', clip: 'pSpin', dur: 3.5 }, { x: a.cx + e.face * 120, y: a.cy, face: -e.face, linger: 0.2 }); },
    events: [...Array.from({ length: 15 }, (_, i) => evAt(1.0 + i * 0.16, e => { const a = e.act, s = gbPhantom(e), side = i % 2 ? 1 : -1;
        e.x = a.cx + side * rnd(60, 140); e.y = clamp(a.cy + rnd(-30, 30), 6, DEPTH - 6); e.face = -side; e.play(i % 2 ? 'rk2' : 'rk1', true); fxAfterimage(e, GB_COL);
        if (s) { s.warp(a.cx - side * rnd(60, 140), clamp(a.cy + rnd(-30, 30), 6, DEPTH - 6)); s.face = side; }
        fxSlashX(a.cx + rnd(-60, 60), a.cy + rnd(-20, 20), rnd(40, 110), rnd(145, 210), i % 2 ? '#e8f8ff' : '#3a88e8'); if (i % 2) sfx.iai(); else sfx.swing(true);
        blast(e, a.cx, a.cy, 300, { dmg: skillDmg(1.8, 0.44, lv), stun: 0.6, airLift: 100, knock: 0, hs: 0.04, sure: true, downHit: true, col: i % 2 ? '#e8f8ff' : '#3a88e8' }, { zMax: 360 }); })),
      ...[0, 1, 2].map(i => evAt(3.7 + i * 0.15, e => { const a = e.act;
        if (i === 0) { e.x = a.cx - e.face * 60; e.play('iaiSpin', true); fxSpr('crossx', a.cx, a.cy, 80, { w: 430, dur: 0.7, grow: [0.4, 1.15], col: '#e8f8ff' }); }
        cam.flash = 0.22 + i * 0.12; cam.flashCol = '#eaf6ff'; cam.shake = 14 + i * 4; sfx.boom(1.2 + i * 0.2); sfx.iai(); if (i === 2) fxBurst(a.cx, a.cy, 65, 440, '#e8f8ff'); else fxShock(a.cx, a.cy, 270 + i * 65, '#3a88e8');
        for (const t of ents) if (hittable(e, t) && Math.abs(t.x - a.cx) < WW * 0.55) applyHit(e, t, { dmg: skillDmg([5, 5, 10][i], [1.4, 1.4, 2.7][i], lv), launch: i === 2 ? 560 : 0, airLift: i < 2 ? 80 : 0, knock: i === 2 ? 220 : 0, hs: 0.18 + i * 0.04, big: 2.1 + i * 0.2, critBonus: i === 2 ? 0.3 : 0, sure: true, downHit: true, col: '#ffffff' }, { proj: true }); }))] }) });
{ const A = SKILLS.gb_awaken, a0 = A.act; A.act = (lv, p) => { const a = a0(lv, p); if (p && p.cool) p.cool.gb_awaken3 = Math.max(p.cool.gb_awaken3 || 0, p.cool.gb_awaken || 0); return a; }; }
// 鬼咲：普攻 / 跑攻 / 后跳中也能叠加幻鬼技能；站立被击时也能用幻鬼技能和幻鬼步；三段刃、鬼步冷却 −1 秒。睥睨万物：浮空 / 倒地时也能用幻鬼步（7 秒冷却）
{
  const inS0 = gbInSword; gbInSword = p => inS0(p) || (gbLv(p, 'gb_bloom') > 0 && p.st === 'act' && !!p.act && (p.act.basic || p.act.name === 'back'));
  // whenHit(p) = 这一刻“只能受击时放”的限制是否生效（通用组语义）：平时不限制；受击 / 倒地 / 浮空时要有鬼咲（站立被击）或睥睨万物（浮空 / 倒地，7 秒冷却）
  const R = SKILLS.gb_retrace; R.whenHit = p => p.st === 'hit' || p.st === 'down' || p.st === 'air'; R.hitStates = ['hit', 'down', 'air'];
  { const q0 = R.req; R.req = p => { if (p.st === 'hit' && !gbLv(p, 'gb_bloom')) return '需要鬼咲'; if ((p.st === 'air' || p.st === 'down') && (!gbLv(p, 'gb_scorn') || (p.cool.gb_retrace_air || 0) > 0)) return '需要睥睨万物'; return q0(p); }; }
  const r0 = R.act; R.act = (lv, p) => { const a = r0(lv, p); if (p && (p.st === 'air' || p.st === 'down')) p.cool.gb_retrace_air = 7; return a; }; R.air = true;
  for (const id of ['gb_issen', 'gb_rend', 'gb_kaiten', 'gb_naraku', 'gb_shinpu']) { const S = SKILLS[id], q0 = S.req; S.whenHit = p => p.st === 'hit'; S.hitStates = ['hit']; S.req = p => p.st === 'hit' && !gbLv(p, 'gb_bloom') ? '需要鬼咲' : q0(p); }
  for (const id of ['triple', 'gb_step']) { const S = SKILLS[id], a0 = S.act; S.act = (lv, p) => { const a = a0(lv, p); if (p && gbJob(p) && gbLv(p, 'gb_bloom') && p.cool[id] > 1 && !(p.act && p.act.skill === id)) p.cool[id] -= 1; return a; }; }   // 鬼咲：冷却 −1 秒
}
CLASSES.sword.passives.push(p => {
  if (!gbJob(p)) return;
  setPassive(p, 'gb_yaksha', gbLv(p, 'gb_yaksha') > 0, { atk: 0.04 + 0.008 * gbLv(p, 'gb_yaksha'), crit: 0.02 + 0.003 * gbLv(p, 'gb_yaksha') });
  setPassive(p, 'gb_bloom', gbLv(p, 'gb_bloom') > 0, { dmg: 0.1 });
  setPassive(p, 'gb_scorn', gbLv(p, 'gb_scorn') > 0, { dmg: 0.06 + 0.012 * gbLv(p, 'gb_scorn') });
});

CLASSES.sword.jobs.ghostblade = { art: 'job/ghostblade', name: '剑影', role: '近战 · 双魂', armor: 'leather', awaken: 'gb_awaken', awakenName: '夜刀神',
  desc: '濒死时被冤魂“幻鬼”附身、两个灵魂共存一体的剑士。鬼步接剑术，幻鬼技能随时叠加，与幻鬼共鸣出招，幻鬼步来去无踪。',
  skills: ['gb_ghostman', 'gb_step', 'gb_chain', 'gb_retrace', 'gb_katana', 'gb_issen', 'gb_power', 'gb_fang', 'gb_rend', 'gb_resonance', 'gb_chainex', 'gb_riko', 'gb_break', 'gb_ghostslash', 'gb_kaiten', 'gb_behead', 'gb_awaken', 'gb_yaksha', 'gb_naraku', 'gb_abyss', 'gb_bloom', 'gb_shinpu', 'gb_dance', 'gb_awaken2', 'gb_scorn', 'gb_mushiki', 'gb_awaken3'] };
CLASSES.sword.cmds.push(['bf', 'gb_step', 'buff'], ['bdf', 'gb_chain'], ['', 'gb_retrace', 'buff'], ['fdf', 'gb_issen'], ['fbf', 'gb_fang'], ['uu', 'gb_rend'], ['uu', 'gb_resonance', 'buff'],
  ['bff', 'gb_riko'], ['ud', 'gb_break'], ['fbdf', 'gb_ghostslash'], ['ddf', 'gb_kaiten'], ['du', 'gb_behead'], ['uudd', 'gb_awaken'],
  ['dud', 'gb_naraku'], ['uff', 'gb_abyss'], ['duf', 'gb_shinpu'], ['udf', 'gb_dance'], ['duff', 'gb_awaken2'], ['bfdf', 'gb_mushiki'], ['bufd', 'gb_awaken3']);
// 剑影不能学：连突刺、卡赞、武器精通（官方）
for (const id of ['dashthrust', 'kazan']) { const S = SKILLS[id]; S.excl = [...new Set([...(S.excl || []), 'ghostblade'])]; }
// 被动：太刀精通（攻击力）、幻鬼之力（攻速 / 移速 / 暴击）
CLASSES.sword.passives.push(p => {
  const on = gbJob(p);
  setPassive(p, 'gb_katana', on && gbLv(p, 'gb_katana') > 0, { atk: 0.03 + 0.006 * gbLv(p, 'gb_katana') });
  const w = gbLv(p, 'gb_power'); setPassive(p, 'gb_power', on && w > 0, { aspd: 0.02 + 0.004 * w, mspd: 0.02 + 0.004 * w, crit: 0.01 + 0.003 * w, critDmg: 0.02 + 0.005 * w });
});
// 官方可用普攻取消后摇：三觉
swordAtkCancel('gb_awaken3', 3.2);
swordFinalize();
