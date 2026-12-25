/* =====================================================================
   91e. 连招练习：决斗场里对着木桩练连招（连招表在 content/combos.js，说明见 docs/COMBO_LAB.md）
   - 决斗场窗口的「连招练习」页：按职业列出连招，标出宽松 / 普通 / 紧（每一步晚按多久还能接上，实测）
   - 练的时候：上方一排步骤，打中一步亮一步；下一步按了就能放出来的时候格子亮起来；断了告诉你断在哪一步、为什么（按早了 / 按晚了多少 / 打空了：远了、高了、在身后 / 按成别的了）
   - 「看示范」：电脑用同样的按键打一遍，可以放慢；示范和自己打走同一套判定
   - 不发金币点券；进度在 save.data.lab = { 连招 id: 连上次数 }，老存档没有这一项 = 都没练过
   - 判定只看真的动作和命中（doAct / applyHit），不改任何战斗规则
   ===================================================================== */
const LAB_FREE = new Set(['idle', 'walk', 'run', 'getup', 'act', 'jump']);   // 木桩能动了 = 连断了
// 对手还飞得太高就先别按：算这一招碰得到人的那一刻它掉到多高，比判定顶还高就再等等（官方上挑约 2 个身高，也是等落下来再接）。连招练习的亮格、示范、电脑对手、连招测试共用
const REACH_T = {};
function airInReach(p, o, s, next, wait = 0) {   // next：下一步。后跳之后紧跟着出招，按后跳那一刻就要算好；wait：再过多久才按（亮格给人看，要算上反应时间）
  if (s === 'back' && SKILLS[next]) s = next;
  if (o.st === 'held') return false;   // 还抓在手里：等甩出去再说
  if (s === 'X' && p.st === 'act' && p.act && p.act.basic && p.act.chain && (p.act.hits || []).some(h => h.launch && h.t0 > p.actT)) return false;   // 手上这一下马上要把人挑起来，现在的高度不作数
  if (o.st !== 'air' || s === 'run' || s === 'back') return true;
  if (SKILLS[s] && SKILLS[s].ai && SKILLS[s].ai.kind === 'otg') return false;   // 只打得到倒地的：等它躺下
  let t, top;
  if (s === 'jump') { t = 0.35; top = 170; }
  else if (SKILLS[s]) {
    const k = [p.cls, jobOf(p), wtypeOf(p), s].join(':'), S = SKILLS[s]; let R = REACH_T[k];
    if (!R) { const a = S.act ? S.act(1, p) : null, H = a && (a.hits || []).filter(h => h.box); R = REACH_T[k] = [S.lead ?? (a ? labLead(a) / 60 : 0), H && H.length ? H[0].box[4] : S.ai && S.ai.kind === 'proj' ? 55 : 95, !!a && a.speed === 'aspd']; }
    t = R[0] / (R[2] ? aspdOf(p) : 1); top = R[1];
  } else {   // 按 X 出来的到底是哪一下：连段的下一刀、跑攻、跳攻的判定高度和出手都不一样
    const q = p.st === 'act' && p.act && p.act.basic && p.act.chain ? p.act : null, nx = q && (typeof q.next === 'function' ? q.next(p) : q.next);
    const a = (nx && p.acts[nx]) || p.acts[s === 'dashX' || p.st === 'run' ? 'dash' : p.st === 'jump' ? 'jatk' : 'atk1'], h = a && a.hits && a.hits.find(q => q.box);
    t = (h ? h.t0 : 0.2) / aspdOf(p); top = h ? h.box[4] : 116;
  }
  const c = p.st === 'act' ? p.act : null;   // 自己手上这一招还要多久才能接：现在按下去也要等到那时候才出手
  if (c && c.basic && c.chain && !SKILLS[s]) t += Math.max(0, (c.chain[0] - p.actT) / (c.spd || 1));
  else if (c && c.skill) t += Math.max(0, ((skillCancelAt(c, SKILLS[c.skill]) ?? c.dur) - p.actT) / (c.spd || 1));
  t = Math.max(0, t + wait + (p.hitstop || 0) - (o.hitstop || 0));
  return o.z + o.vz * t - JUGGLE.grav * airGravity(o) * GRAV / JUGGLE.grav * t * t / 2 <= top + p.z + 10;
}
const labLead = a => { const t = Math.min(...(a.hits || []).map(h => h.t0), ...((a.hits || []).length ? [] : (a.events || []).filter(e => e.t > 0.05).map(e => e.t))); return Math.round(isFinite(t) ? t / (a.spd || 1) * 60 : 6); };   // 出手到第一下打到要几帧
const LAB_TOL = t => t >= 500 ? ['宽松', '#8ae89a'] : t >= 240 ? ['普通', '#ffd24a'] : ['紧', '#ff9a7a'];
const lab = {
  state: 'none', tk: 0, C: null, kit: null, saved: null, el: null, R: null, demoOn: false, slow: false, f: 0,
  on() { return this.state !== 'none'; },
  data() { const d = save.data; return d ? (d.lab ??= {}) : {}; },
  list(cls, job) { const lv = duelKit(cls, job).lv; return COMBO_LAB.filter(c => c.cls === cls && (!c.job || c.job === job) && c.steps.every(s => !SKILLS[s] || (lv[s] > 0 && skillAllowed(s, job)))).sort((a, b) => (a.job ? 1 : 0) - (b.job ? 1 : 0) || b.tol - a.tol); },
  /* ---------------- 进出 ---------------- */
  enter(id) {
    const why = tower.why(); if (why) { toastMsg(why, '#ffd0a0'); return; }
    const C = COMBO_LAB.find(c => c.id === id); if (!C) return;
    if (arena.q) arena.leave();
    const K = this.kit = netDuel.kit(); this.equip = { ...inv.equip }; this.bar0 = K.bar.slice(); this.L = this.list(K.cls, K.job);
    menus.closeAll(); input.clearAll(); this.state = 'load'; const tk = ++this.tk;
    const B = ['spr:' + K.cls, 'spr:sword', 'bg:ruinsDark']; if (K.look && K.look.set) B.push(`spr:${K.cls}@${K.look.set}`); if (K.job === 'paramedic') B.push('spr:pmsuit');   // 战斗服穿上以后普攻是近身的刀，不等它在场上慢慢换
    return withLoading(B, () => { if (this.state !== 'load' || tk !== this.tk) return; if (game.scene !== 'town' || !save.live) { this.state = 'none'; return; } menus.closeAll(); netDuel.freeze.call(this); this.open(C); });
  },
  // 换一套连招：要用到的技能不在技能栏上就补进空格，没有空格就从最后一格往前换
  open(C) {
    const K = this.kit, bar = this.bar0.slice(), need = [...new Set(C.steps.filter(s => SKILLS[s]))], max = touch.on ? 10 : bar.length;   // 手机上前 10 格是一点就放的按钮，后 4 格要滑屏：要用的都放前 10 格
    for (const id of need) { const j = bar.indexOf(id); if (j >= 0 && j < max) continue; let i = bar.indexOf(null); if (i < 0 || i >= max) for (i = max - 1; i > 0 && need.includes(bar[i]); i--); if (j >= 0) bar[j] = bar[i]; bar[i] = id; }
    this.C = C; this.win = 0; this.try = 0; this.closeEl(); input.clearAll(); game.speedMul = 1; this.demoOn = false;
    duel.start({ a: K.cls, b: 'sword', ja: K.job, jb: null, wa: C.noWt === K.wt ? null : K.wt, lv: DUEL_CFG.lv, ai: 1, auto: false, theme: 'ruinsDark', nameA: K.name, nameB: '木桩', me: { skillBar: bar, equip: this.equip } });
    const b = duel.b, a = duel.a; b.brain = null; b.control = e => e.pad.frame(game.t); const c0 = a.control; a.control = (e, dt) => { if (lab.demoOn) lab.bot(e, dt); else c0(e, dt); };
    duel.state = 'fight'; duel.guardT = 0; duel.msgT = 0; this.state = 'on'; this.reset(); if (C.noWt && C.noWt === K.wt) this.say = `${WTYPES[K.wt].name}打不出这一套，练习里先换成${WTYPES[duel.a.kit.wtype].name}`; this.build();
  },
  go(d) { const i = this.L.indexOf(this.C); this.open(this.L[(i + d + this.L.length) % this.L.length]); },
  drop() { this.tk++; game.speedMul = 1; this.demoOn = false; this.closeEl(); this.state = 'none'; this.saved = null; },
  back() { game.speedMul = 1; this.demoOn = false; this.closeEl(); return tower.back.call(Object.assign(this, { closeEnd() { } })); },
  closeEl() { if (this.el) { this.el.remove(); this.el = null; this.hint(null); } },
  /* ---------------- 一次尝试 ---------------- */
  reset() {
    const A = duel.a, B = duel.b, C = this.C; A.interrupt(); B.interrupt(); clearAllSummons('round'); ents.length = 0; ents.push(A, B);   // 上一次留下的召唤物、印记、还没炸的定时伤害、被扔出去的弧线都清掉，不然会打到新的木桩
    projs.length = 0; groundFx.length = 0; game.timers.length = 0; game.timeStop = 0; game.cutin = null;
    [[A, 560 - C.dist / 2, 1], [B, 560 + C.dist / 2, -1]].forEach(([p, x, f]) => { Object.assign(p, { x, y: DEPTH / 2, z: 0, vx: 0, vy: 0, vz: 0, face: f, hp: p.hpMax, mp: p.mpMax, invul: 0, superArmor: 0, stun: 0, hitstop: 0, act: null, grabbed: null, heldBy: null, thrown: null, status: {}, buffs: {}, chasers: [], cool: {}, charges: {}, rot: 0, pvpLockT: 0, pvpDownT: 0, pvpImm: {}, techHold: false, recoverLand: false, burning: false }); p.setState('idle'); p.play('idle', true); resetCmb(p); applyBuffs(p); });
    if (C.job === 'asura') A.buffs.as_mark = { t: 999, n: 3 };
    this.ph = 'ready'; this.mis = this.say = null; this.hold(true); game.combo = game.comboDmg = 0;
    this.R = C.steps.map(s => ({ s, start: null, hit: null, hits: 0, acts: [], late0: 0, over: 0, geo: null })); this.freeAt = this.lastHit = this.wrong = this.src = null; this.press = {}; this.acts = []; this.log = []; this.dmg = this.nHit = this.f = this.okF = this.idle = this.botR = this.botI = 0; this.now = false;
  },
  // 还没出手之前，让木桩一直保持起手状态：站着 / 躺着 / 停在空中，位置不变
  hold(first) {
    const B = duel.b, C = this.C; if (this.mis) return; Object.assign(B, { x: 560 + C.dist / 2, y: DEPTH / 2, vx: 0, vy: 0 });
    if (C.start === 'down') { if (first || B.st !== 'down') B.setState('down'); B.stT = 0; B.downTime = downTimeOf(B); B.cmb.landed = true; B.cmb.landT = game.t; }
    else if (C.start === 'air') { if (first || B.st !== 'air') B.setState('air'); B.z = 60; B.vz = 0; }
  },
  cur() { return this.R.findIndex(r => r.start === null); },
  onAct(id, basic, act) { if (this.ph === 'ready' || this.ph === 'run') this.acts.push({ id, basic, act }); },
  onHit(act, dmg) { if (this.ph === 'ready' || this.ph === 'run') this.log.push({ act, dmg }); },
  same(s, a) { return s === a.id || ((s === 'X' || s === 'dX' || s === 'dashX') && a.basic && a.id !== 'back'); },
  // 第 i 步的前一步已经有结果了（打中，或者只要放出来就算的放出来了）
  fed(i) { const r = this.R[i - 1]; return !r || r.hit !== null || (r.start !== null && this.C.noHit.includes(r.s) && this.f - r.start > 6); },
  // 现在按第 i 步，ahead 秒以内放不放得出来（按键会替你留 0.3 秒）。这一招后面还有打击时只往前看一点点：每打中一下都会顿一下，看远了不准
  can(i, ahead = 0) {
    const A = duel.a, a = A.st === 'act' ? A.act : null, s = this.R[i].s, S = SKILLS[s]; ahead = Math.max(0, ahead - Math.max(0, A.hitstop)); if (a && ahead && (a.hits || []).concat(a.events || []).some(h => (h.t1 ?? h.t) > A.actT)) ahead = Math.min(ahead, 0.08);
    if (S && ((A.cool[skillNow(A, s)] || 0) > ahead || (!airOk(A, S) && (A.z <= 0 || landIn(A) > ahead)))) return false;
    if (!a) return A.free;
    const k = [A.actT, A._soft, A._gcancel]; A.actT += ahead * (a.spd || 1);
    const r = A.actT >= a.dur || (S ? canCancelInto(A, s) : (!!a.basic && this.btn(s) === 'attack') || skillCancelBasicOk(A));
    [A.actT, A._soft, A._gcancel] = k; return r;
  },
  // 这一步最近一次按键是哪一帧：技能栏的键，或者搓招的指令键
  pressed(s) { const P = this.press; return Math.max(...[this.btn(s), ...(SKILLS[s] ? ['cmd', 'cmdB'] : [])].map(k => P[k] || 0)); },
  // 还有没有没落地的伤害：动作没完、飞出去的东西还在、定时的还没到
  live(r) { const on = x => !!x && r.acts.includes(x); return on(duel.a.act) || projs.some(p => on(p.labAct) || on(p.srcAct)) || (this.f - r.start < 300 && r.acts.some(a => a && a.labN > 0)); },
  // 每帧：先认动作，再认命中，再看断没断
  tick(dt) {
    const A = duel.a, B = duel.b, R = this.R; duel.timer = 99; duel.state = 'fight'; if (B.hp < B.hpMax * 0.3) B.hp = B.hpMax * 0.3;
    if (this.ph === 'fail' || this.ph === 'win') { this.endT -= dt; if (this.endT <= 0 && (A.free || this.endT < -1.5)) { if (this.demoOn) this.stopDemo(); this.reset(); this.paint(); } return; }
    const f = ++this.f, MV = ['jump', 'run', 'back']; if (this.ph === 'ready') this.hold(); for (const e of ents) if (e !== A && e !== B) e.labAct ??= A.act;
    if (!this.demoOn) for (const b of BUF_ACTS) if (input.hit(b)) this.press[b] = f;
    const begin = (r, act) => { r.start = f; if (act) r.acts.push(act.act, act.tok); else r.hit = f; r.late0 = this.freeAt === null ? 0 : f - this.freeAt; r.geo = { dx: (B.x - A.x) * A.face, dy: Math.abs(B.y - A.y), z: B.z, st: B.st }; this.okF = 0; if (this.ph === 'ready') { this.ph = 'run'; this.try++; this.say = null; } this.paint(); };
    let i = this.cur();
    if (i >= 0 && !this.mis && ((R[i].s === 'jump' && A.st === 'jump' && A.z > 0) || (R[i].s === 'run' && A.st === 'run')) && (i > 0 || this.ph === 'ready')) begin(R[i]);
    for (const a of this.acts) { if (this.mis) break; i = this.cur(); const r = R[i], pv = i < 0 ? R[R.length - 1] : R[i - 1];
      if (pv && pv.acts.length && pv.s === a.id && (!r || r.s !== a.id || pv.hit === null)) pv.acts.push(a.act, a.tok);   // 同一招的后一段动作（里鬼剑术、藤鞭拉回这类），不是又按了一次
      else if (r && this.same(r.s, a)) begin(r, r.s === 'back' ? null : a);
      else if (a.id === 'back') continue;
      else if (this.ph === 'run') this.wrong = { i, ...a }; else this.mis = { f, ...a }; }
    this.acts.length = 0;
    if (this.mis) { if (A.free && f - this.mis.f > 12 && !projs.length) { const s = `第一步是「${this.nameOf(R[0].s)}」，你按成了「${this.nameAct(this.mis)}」`; this.reset(); this.say = s; this.paint(); } return; }   // 第一下就按错：等这一下打完，木桩放回原位重来
    if (this.ph !== 'run') { this.log.length = 0; return; }
    if (LAB_FREE.has(B.st) && this.lastHit !== null && this.freeAt === null) this.freeAt = f;
    for (const L of this.log) {
      this.dmg += L.dmg; this.nHit++; const k = L.act ? R.findIndex(r => r.acts.includes(L.act)) : -1, r = R[k];
      if (r && r.hit === null && this.freeAt !== null) return this.fail(k, 'late', f - this.freeAt);
      if (r) { r.hits++; if (r.hit === null) { r.hit = f; this.paint(); } } this.lastHit = f; this.freeAt = null;
    }
    this.log.length = 0;
    // 放出来了却没打中：动作结束、飞出去的和定时的也都没了；地上的火、雷这类晚一点才打中，多等一会儿
    let wait = false; for (let k = 0; k < R.length; k++) { const r = R[k]; if (r.start === null || r.hit !== null || this.C.noHit.includes(r.s)) continue; wait = true;
      if (this.live(r) || f - r.start < 4) { r.over = 0; continue; }
      if (++r.over > (r.s === 'X' || r.s === 'dX' ? 10 : 45)) return this.fail(k, r.late0 > 0 ? 'late' : 'miss', r.late0 + labLead(r.acts[0])); }   // 出手的时候它已经能动了 = 晚了；按时出手没碰到 = 打空
    i = this.cur();
    if (i < 0) { const r = R[R.length - 1]; if (!wait && (!r.acts.includes(A.act) || f - r.start > 90)) this.done(); return; }
    const S = this.R[i], now = this.fed(i) && this.can(i, 0.25) && (!S || airInReach(duel.a, duel.b, S.s, this.R[i + 1] && this.R[i + 1].s, 0.17)); if (now !== this.now) { this.now = now; this.paint(); }
    if (!this.okF && this.fed(i) && this.can(i) && (!S || airInReach(duel.a, duel.b, S.s, this.R[i + 1] && this.R[i + 1].s))) this.okF = f;
    // 下一步还没出来：木桩已经能动了（或者跳起来又落地了），再等一会儿，看是按早了、按错了还是根本没按。前一步还没结果时先不判
    const pv = R[i - 1]; this.idle = this.lastHit === null && MV.includes(pv.s) && A.free && A.z <= 0 && f - pv.start > 20 ? this.idle + 1 : 0;
    if (wait || !(this.idle > 20 || (this.freeAt !== null && f - this.freeAt > 30))) return;
    const p = this.pressed(R[i].s), early = p > pv.start && (this.freeAt === null || p < this.freeAt); this.fail(i, this.wrong && this.wrong.i === i ? 'wrong' : early ? 'early' : 'none', early && this.okF ? Math.max(0, this.okF - p - 18) : 0);
  },
  btn(s) { return s === 'X' || s === 'dX' || s === 'dashX' ? 'attack' : s === 'jump' || s === 'back' ? 'jump' : 's' + game.skillBar.indexOf(s); },
  nameOf(s) { return s === 'X' ? '普攻' : s === 'dX' ? '↓+普攻' : s === 'dashX' ? '跑攻' : s === 'jump' ? '跳' : s === 'run' ? '往前跑' : s === 'back' ? '后跳' : SKILLS[s].name; },
  nameAct(a) { return a.basic ? '普攻' : SKILLS[a.id] ? SKILLS[a.id].name : '别的'; },
  keyOf(s) { const k = a => keyName(a), dir = duel.a && duel.b && duel.b.x < duel.a.x ? '←←' : '→→'; if (touch.on) return ''; return s === 'run' ? dir : s === 'dX' ? '↓+' + k('attack') : s === 'back' ? '↓+' + k('jump') : k(this.btn(s)); },
  fail(k, why, n) {
    const r = this.R[k], g = r.geo || {}, nm = this.nameOf(r.s), sec = v => (v / 60).toFixed(2) + ' 秒', key = touch.on ? '' : ' ' + this.keyOf(r.s);
    const W = { late: `「${nm}」晚了 ${sec(Math.max(1, n))}，它已经能动了`, none: `「${nm}」没接上：格子亮起来就按${key}`,
      early: `「${nm}」按早了${n > 0 ? ' ' + sec(n) : ''}：上一招还没收住，这一下没算。等格子亮起来再按`, wrong: `这一步是「${nm}」，你按成了「${this.wrong ? this.nameAct(this.wrong) : ''}」`,
      miss: `「${nm}」打空了：${g.dx < -10 ? '它在你身后，先转身' : g.dy > 22 ? '上下没对齐' : g.z > 110 ? '它太高了，等它落下来一点' : g.dx > Math.max(90, this.C.dist + 40) ? '离得太远，往前走一步再按' : g.st === 'down' ? '它已经落地，这招打不到躺着的' : g.z > 45 ? '它还在高处，等它落到身前再按' : '站位差一点，再靠近一点试试'}` };
    r.bad = true; this.why = why; this.ph = 'fail'; this.endT = this.demoOn ? 0.8 : 1.5; this.msg = W[why]; this.paint(); sfx.miss ? sfx.miss() : 0;
  },
  done() {
    this.ph = 'win'; this.endT = 1.6; const pc = (this.dmg / duel.b.hpMax * 100).toFixed(1), s = `${this.nHit} 段 · ${pc}% 伤害`;
    if (this.demoOn) { this.msg = `示范完毕：${s}。轮到你了`; this.paint(); return; }
    const D = this.data(), first = !D[this.C.id]; D[this.C.id] = (D[this.C.id] | 0) + 1; this.win++; this.msg = `连上了！${s}${first ? '　第一次连上这一套' : `　已连上 ${D[this.C.id]} 次`}`;
    if (first) { const X = achData(); if (X) { X.c.lab = Object.keys(D).length; ACH.dirty = true; } }
    try { save.persist(); } catch (e) { /* 存不进去：回城时还会再写 */ }
    sfx.clear ? sfx.clear() : 0; this.paint();
  },
  /* ---------------- 示范：电脑用真的按键打一遍（和 test/pk_combo.mjs 同一套打法） ---------------- */
  demo(slow) { if (this.state !== 'on') return; this.slow = !!slow; this.reset(); duel.a.pad = new Pad(); this.demoOn = true; game.speedMul = slow ? 0.45 : 1; this.paint(); },
  stopDemo() { this.demoOn = false; game.speedMul = 1; duel.a.pad = input; input.clearAll(); },
  bot(e, dt) {
    const A = e, B = duel.b, R = this.R, P = A.pad, dx = B.x - A.x, i = this.cur(), S = R[i], pv = R[i - 1]; let hold = dx * A.face < -8 || (Math.abs(dx) > 46 && (!A.act || Math.abs(dx) > 70)) ? Math.sign(dx) : 0;
    if (this.ph === 'ready' && this.f < 24) { P.frame(game.t); playerControl(e, dt); return; }
    if (S && !this.mis && (this.ph === 'run' || this.ph === 'ready')) {
      if (this.botI !== i) { this.botI = i; this.botR = 0; }
      const go = !pv || pv.hit !== null || (this.C.noHit.includes(pv.s) && this.f - pv.start > 6) || (pv.s === S.s && S.s === 'X' && this.f - pv.start > 4) || (pv.start !== null && this.f - pv.start > 24 && !pv.acts.includes(A.act)); if (go) this.botR++;
      if (S.s === 'run' && go) { P.runDir = Math.sign(dx) || 1; hold = P.runDir; }
      else if (go && airInReach(A, B, S.s, R[i + 1] && R[i + 1].s) && (this.f + this.try) % 4 === 0) { if (S.s === 'dX' || S.s === 'back') this.botD = 5; P.tap(this.btn(S.s)); }
    }
    if (this.botD > 0) { this.botD--; P.hold('down'); } else if (hold) P.hold(hold > 0 ? 'right' : 'left');
    P.frame(game.t); playerControl(e, dt);
  },
  /* ---------------- 界面：上方一排步骤 + 一句话 + 按钮 ---------------- */
  build() {
    const C = this.C, T = LAB_TOL(C.tol), B = (t, fn, k) => h('button', { class: 'btn', onclick: ev => { ev.currentTarget.blur(); sfx.click(); fn(); } }, t, k && !touch.on ? h('span', { class: 'kbd' }, k) : null);
    const icon = s => { if (!SKILLS[s]) return h('span', { class: 'lbi' }, s === 'X' || s === 'dX' ? '攻' : s === 'run' ? '跑' : '跳'); return h('img', { src: skillIconSrc(s, 64), draggable: 'false' }); };
    this.chips = C.steps.map(s => h('div', { class: 'lbs' }, icon(s), h('b', {}, this.nameOf(s)), touch.on ? null : h('i', {}, this.keyOf(s))));
    this.line = h('div', { class: 'lbm' }); this.cnt = h('span', { class: 'lbc' });
    this.el = h('div', { class: 'lab' + (C.steps.length > 6 ? ' many' : '') + (touch.on ? ' tch' : '') },
      h('div', { class: 'lbh' }, h('b', {}, C.name), h('span', { class: 'twtag', style: `background:${T[1]}` }, T[0]), C.start !== 'stand' ? h('span', { class: 'dim' }, C.start === 'down' ? '对手躺着开始' : '对手在空中开始') : null, this.cnt),
      h('div', { class: 'lbr' }, this.chips), this.line,
      h('div', { class: 'lbb' }, B('看示范', () => this.demo(false), '回车'), B('慢放', () => this.demo(true)), B('重来', () => { if (this.demoOn) this.stopDemo(); this.reset(); this.paint(); }, '退格'), B('上一套', () => this.go(-1)), B('下一套', () => this.go(1)), B('回城镇', () => this.back())));
    dom.appendChild(this.el); this.paint();
  },
  paint() {
    if (!this.el) return; const i = this.cur(), D = this.data()[this.C.id] | 0, lit = i >= 0 && !this.mis && (this.ph === 'ready' || (this.ph === 'run' && this.now));
    this.chips.forEach((el, k) => { const r = this.R[k]; el.className = 'lbs' + (r.bad ? ' bad' : r.hit !== null ? ' ok' : r.start !== null ? ' go' : k === i && this.ph !== 'fail' ? ' cur' + (lit ? ' now' : '') : ''); });
    this.line.className = 'lbm ' + (this.ph === 'win' ? 'ok' : this.ph === 'fail' || this.say ? 'bad' : '');
    this.line.textContent = this.ph === 'win' || this.ph === 'fail' ? this.msg : this.say ? this.say : this.demoOn ? (this.slow ? '慢放示范中…' : '示范中…') : this.C.tip;
    this.cnt.textContent = D ? `连上 ${D} 次` : ''; this.hint(lit && !this.demoOn ? this.R[i].s : null);
  },
  // 手机上格子没有键名，直接让该按的那个按钮亮一圈
  hint(s) { const k = s === null ? null : this.btn(s); for (const b of touch.btns) b.el.classList.toggle('labhint', k !== null && (b.id === 'atk' ? k === 'attack' : b.id === 'jump' ? s === 'jump' : b.id === 'bs' ? s === 'back' : b.el._slot ? 's' + b.el._slot() === k : false)); },
  /* ---------------- 决斗场窗口里的「连招练习」页 ---------------- */
  draw(box) {
    const p = game.player, job = game.job, L = p ? this.list(p.cls, job) : [], D = this.data(), n = L.filter(c => D[c.id]).length;
    box.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between' }, h('span', {}, `${CLASSES[p.cls].name}${job ? ' · ' + CLASSES[p.cls].jobs[job].name : ''}`), h('span', { style: 'color:#ffd24a' }, `练会 ${n} / ${L.length}`)),
      ...L.map(C => { const T = LAB_TOL(C.tol); return h('div', { class: 'lbrow' + (D[C.id] ? ' done' : ''), onclick: () => { sfx.click(); this.enter(C.id); } },
        h('div', { class: 'row', style: 'gap:.5em;align-items:center' }, h('b', {}, (D[C.id] ? '✓ ' : '') + C.name), h('span', { class: 'twtag', style: `background:${T[1]}` }, T[0]), C.job ? null : h('span', { class: 'small dim' }, '通用'), C.noWt ? h('span', { class: 'small dim' }, WTYPES[C.noWt].name + '打不出') : null),
        h('div', { class: 'small', style: 'color:#ffe8c0' }, C.steps.map(s => this.nameOf(s)).join(' → ')), h('div', { class: 'small dim' }, C.tip)); }),
      ...(L.length ? [] : [h('div', { class: 'dueltip' }, '这个职业转职以后才有连招可练。')]),
      h('div', { class: 'dueltip' }, '对着木桩练，断了会告诉你断在哪一步、早了还是晚了，也可以先看电脑示范。下一步该按的时候格子会亮起来。「宽松」的每一步晚半秒也接得上。要用的技能会自动放到技能栏上，回城后恢复原样。'));
  },
};
/* ---- 认动作、认命中：每一下伤害都要知道是哪一招放的（飞出去的、定时的、召唤物打的都算），认不出来的只算伤害，不算接上 ---- */
lab.as = function (act, fn) { if (act) act.labN = (act.labN | 0) + 1; return function (...v) { const k = lab.src; lab.src = act; if (act) act.labN--; try { return fn.apply(this, v); } finally { lab.src = k; } }; };
lab.keep = (act, fn) => function (...v) { const k = lab.src; lab.src = act; try { return fn.apply(this, v); } finally { lab.src = k; } };
lab.who = () => lab.src || duel.a.act;
{ const d0 = Ent.prototype.doAct; Ent.prototype.doAct = function (def, ex) {
  const r = d0.call(this, def, ex); if (lab.state !== 'on' || !this.act || !def) return r;
  if (this === duel.a) lab.onAct((ex && ex.skill) || def.name, !!def.basic, this.act); else if (this.owner === duel.a && (lab.src || lab.inA)) this.act.labAct = lab.who(); return r;   // 指挥召唤物出手（熊爪这类）：算在这一招上
}; }
{ const u0 = Ent.prototype.update; Ent.prototype.update = function (dt) { if (lab.state !== 'on' || this !== duel.a) return u0.call(this, dt); lab.inA = true; try { return u0.call(this, dt); } finally { lab.inA = false; } }; }
{ const c0 = castSkill; castSkill = function (p, id, v, key) {   // 变形 / 瞬发技能：动作名和技能 id 不一样，按按下去的那个技能算
  if (lab.state !== 'on' || p !== duel.a) return c0.call(this, p, id, v, key);
  const n = lab.acts.length, cd = p.cool[id] || 0, tok = { name: id }, k = lab.src; let r; lab.src = tok; try { r = c0.call(this, p, id, v, key); } finally { lab.src = k; }
  if (r) { if (lab.acts.length > n) Object.assign(lab.acts[lab.acts.length - 1], { id, tok }); else if ((p.cool[id] || 0) > cd) lab.onAct(id, false, tok); } return r;
}; }
{ const a0 = game.after; game.after = function (t, fn) { const act = lab.state === 'on' && lab.who(); return a0.call(this, t, act ? lab.as(act, fn) : fn); }; }
{ const t0 = telegraph; telegraph = function (o) { const g = t0(o), act = lab.state === 'on' && lab.who(); if (act && g.fire) g.fire = lab.as(act, g.fire); return g; }; }
{ const s0 = spawnProj; spawnProj = function (o) { const p = s0(o); if (lab.state === 'on' && p && p.owner === duel.a) { const act = p.labAct = lab.who(); if (act) for (const k of ['update', 'onEnd', 'onHitT', 'onGround']) if (p[k]) p[k] = lab.keep(act, p[k]); } return p; }; }
{ const h0 = applyHit; applyHit = function (a, t, hit, opt) {
  if (lab.state !== 'on' || t !== duel.b) return h0.call(this, a, t, hit, opt);
  const sp = opt && opt.srcProj, act = (sp && (sp.labAct || sp.srcAct)) || lab.src || (a !== duel.a && ((a.act && a.act.labAct) || a.labAct)) || duel.a.act, hp = t.hp, r = h0.call(this, a, t, hit, opt); if (r && hp > t.hp) lab.onHit(act, hp - t.hp); return r;
}; }
{ const u0 = duel.update; duel.update = function (dt) { if (lab.state !== 'on') return u0.call(this, dt); u0.call(this, dt); if (lab.state === 'on') lab.tick(dt); }; }
{ const o0 = duel.drawOverlay; duel.drawOverlay = function (c) { if (!lab.on()) o0.call(this, c); }; }   // 练习时不画血条和计时
window.addEventListener('keydown', e => { if (lab.state !== 'on' || menus.top() || e.repeat) return; if (e.code === 'Backspace') { if (lab.demoOn) lab.stopDemo(); lab.reset(); lab.paint(); e.preventDefault(); } else if (e.code === 'Enter') lab.demo(false); });
DUEL_TABS.push({ id: 'lab', name: '连招练习', draw(box) { lab.draw(box); } });
addStyle('.lab{position:absolute;left:50%;top:1.2em;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.4em;z-index:9;pointer-events:none;max-width:96%;font-size:1.22em}.lab .twtag{text-shadow:none}.lab button{pointer-events:auto}.lbh{display:flex;gap:.6em;align-items:center;font-size:1.15em;text-shadow:0 0 .3em #000,0 .08em .1em #000}.lbh b{color:#ffe08a}.lbc{color:#a8f0b8;font-size:.8em}' +
  '.lbr{display:flex;gap:.35em;justify-content:center}.lbs{position:relative;display:flex;flex-direction:column;align-items:center;gap:.15em;min-width:4.7em;padding:.35em .3em .3em;background:rgba(14,9,12,.86);border:.12em solid rgba(232,194,106,.3);border-radius:.3em;opacity:.75}.lbs img,.lbi{width:2.5em;height:2.5em;border-radius:.2em}.lbi{display:flex;align-items:center;justify-content:center;background:#3a2c22;color:#ffe8c0;font-weight:900;font-size:1em}' +
  '.lbs b{font-size:.75em;font-weight:700;white-space:nowrap}.lbs i{font-style:normal;font-size:.8em;font-weight:800;color:#1a0f0a;background:#e8d8b0;border-radius:.2em;padding:0 .45em}.lbs.cur{border-color:#ffe08a;opacity:1;box-shadow:0 0 .7em rgba(255,208,90,.6)}.lbs.now{background:#6a4a10;border-color:#fff0b0;transform:scale(1.1);box-shadow:0 0 1.1em #ffd24a}.lbs.now i{background:#ffe08a}#touch .tbtn.labhint{box-shadow:0 0 0 .5em #ffe08a,0 0 3em .6em rgba(255,210,74,.85)}.lbs.go{border-color:#7ac8ff;opacity:1}.lbs.ok{border-color:#5ad87a;background:rgba(18,60,32,.9);opacity:1}.lbs.bad{border-color:#ff5a4a;background:rgba(80,16,14,.92);opacity:1}' +
  '.lab.many{font-size:1.05em}.lbm{font-size:1em;font-weight:700;padding:.25em .9em;border-radius:.3em;background:rgba(14,9,12,.82);color:#ffe8c0}.lbm.ok{color:#8af0a0}.lbm.bad{color:#ffb0a0}.lbb{display:flex;gap:.35em}.lbb .btn{font-size:.78em;padding:.25em .7em}.lbb .kbd{margin-left:.4em}.lab.tch{top:4px}.lab.tch .lbb{order:-1;gap:6px}.lab.tch .lbb .btn{font-size:12px;min-height:36px;min-width:56px;padding:0 6px;white-space:nowrap}' +
  '.lbrow{border:.08em solid rgba(232,194,106,.3);border-radius:.25em;padding:.35em .6em;cursor:pointer;background:rgba(0,0,0,.28);display:flex;flex-direction:column;gap:.15em}.lbrow:hover{background:rgba(232,194,106,.16)}.lbrow.done{border-color:rgba(90,216,122,.5)}');
